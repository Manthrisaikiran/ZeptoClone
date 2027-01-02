(function (window) {
  "use strict";

  const Zepto = (window.Zepto = window.Zepto || {});
  const { escapeHtml, debounce, getUrlParam } = Zepto.utils;

  const PAGE_SIZE = 24;

  const state = {
    query: "",
    category: "all",
    sort: "relevance",
    inStockOnly: false,
    loadedItems: [],
    totalRemote: 0,
    skip: 0,
    visibleSliceCount: PAGE_SIZE,
    requestSeq: 0,
    activeController: null,
  };

  function getElements() {
    return {
      grid: document.getElementById("products-grid"),
      searchInput: document.getElementById("products-search-input"),
      clearSearchBtn: document.getElementById("products-search-clear"),
      categorySelect: document.getElementById("category-filter"),
      sortSelect: document.getElementById("sort-filter"),
      inStockCheckbox: document.getElementById("in-stock-filter"),
      resultsCount: document.getElementById("results-count-text"),
      loadMoreWrap: document.getElementById("load-more-wrap"),
      loadMoreBtn: document.getElementById("load-more-btn"),
    };
  }

  function applySortAndStock(items) {
    let list = [...items];

    if (state.inStockOnly) {
      list = list.filter((item) => item.stock > 0);
    }

    if (state.sort === "price-asc") {
      list.sort((a, b) => a.price - b.price);
    } else if (state.sort === "price-desc") {
      list.sort((a, b) => b.price - a.price);
    } else if (state.sort === "discount") {
      list.sort((a, b) => b.discountPercentage - a.discountPercentage);
    } else if (state.sort === "rating") {
      list.sort((a, b) => b.rating - a.rating);
    }

    return list;
  }

  function renderCurrentList() {
    const els = getElements();
    if (!els.grid) return;

    const processed = applySortAndStock(state.loadedItems);
    const isDefaultBrowse = !state.query && state.category === "all" && state.sort === "relevance" && !state.inStockOnly;
    const toDisplay = isDefaultBrowse
      ? processed
      : processed.slice(0, state.visibleSliceCount);

    if (els.resultsCount) {
      const scope = state.query
        ? ` for "${state.query}"`
        : state.category !== "all"
        ? ` in ${state.category.replace(/-/g, " ")}`
        : "";
      els.resultsCount.textContent = `Showing ${toDisplay.length} of ${processed.length} products${scope}`;
    }

    if (!toDisplay.length) {
      Zepto.ui.renderStateCard(els.grid, {
        icon: "fa-magnifying-glass",
        title: "No matching products found",
        message: state.query
          ? `We couldn't find any products matching "${state.query}". Try a different keyword or reset filters.`
          : "Try adjusting your selected category or stock filter.",
        actionText: "Reset Filters",
        onAction: resetFilters,
      });
      if (els.loadMoreWrap) els.loadMoreWrap.style.display = "none";
      return;
    }

    els.grid.innerHTML = toDisplay.map(Zepto.ui.renderProductCard).join("");
    if (Zepto.analytics) {
      const listId = state.category !== "all" ? `products_${state.category}` : "all_products";
      const listName = state.category !== "all" ? `Products: ${state.category}` : "All Products";
      Zepto.analytics.trackViewItemList(listId, listName, toDisplay);
    }

    if (els.loadMoreWrap && els.loadMoreBtn) {
      const hasMoreRemote = isDefaultBrowse && state.loadedItems.length < state.totalRemote;
      const hasMoreLocal = !isDefaultBrowse && processed.length > state.visibleSliceCount;
      const showLoadMore = hasMoreRemote || hasMoreLocal;

      els.loadMoreWrap.style.display = showLoadMore ? "flex" : "none";
      els.loadMoreBtn.disabled = false;
      els.loadMoreBtn.textContent = hasMoreRemote
        ? `Load More Products (${state.totalRemote - state.loadedItems.length} remaining)`
        : `Show More (${processed.length - state.visibleSliceCount} more)`;
    }
  }

  function syncSearchRobotsMeta() {
    const robotsMeta = document.querySelector('meta[name="robots"]');
    if (!robotsMeta) return;
    robotsMeta.setAttribute("content", state.query ? "noindex, follow" : "index, follow");
  }

  function resetFilters() {
    const els = getElements();
    state.query = "";
    state.category = "all";
    state.sort = "relevance";
    state.inStockOnly = false;
    state.visibleSliceCount = PAGE_SIZE;

    if (els.searchInput) els.searchInput.value = "";
    if (els.clearSearchBtn) els.clearSearchBtn.classList.remove("visible");
    if (els.categorySelect) els.categorySelect.value = "all";
    if (els.sortSelect) els.sortSelect.value = "relevance";
    if (els.inStockCheckbox) els.inStockCheckbox.checked = false;

    const url = new URL(window.location.href);
    url.searchParams.delete("q");
    window.history.replaceState({}, "", url);
    syncSearchRobotsMeta();

    loadProducts(true);
  }

  async function loadProducts(reset = true) {
    const els = getElements();
    if (!els.grid) return;

    if (state.activeController) {
      state.activeController.abort();
    }
    state.activeController = new AbortController();
    const mySeq = ++state.requestSeq;

    if (reset) {
      state.skip = 0;
      state.loadedItems = [];
      state.visibleSliceCount = PAGE_SIZE;
      Zepto.ui.renderSkeletonGrid(els.grid, 8);
      if (els.loadMoreWrap) els.loadMoreWrap.style.display = "none";
    }

    try {
      let result;
      if (state.query) {
        result = await Zepto.api.searchProducts(state.query, {
          signal: state.activeController.signal,
          limit: 100,
        });
        if (mySeq !== state.requestSeq) return;
        let items = result.products;
        if (state.category !== "all") {
          items = items.filter((p) => p.category === state.category);
        }
        state.loadedItems = items;
        state.totalRemote = items.length;
      } else if (state.category !== "all") {
        result = await Zepto.api.fetchProductsByCategory(state.category, {
          signal: state.activeController.signal,
        });
        if (mySeq !== state.requestSeq) return;
        state.loadedItems = result.products;
        state.totalRemote = result.total;
      } else if (state.sort !== "relevance" || state.inStockOnly) {
        // Fetch full catalog once when sorting/filtering across all categories
        const all = await Zepto.api.fetchAllProducts();
        if (mySeq !== state.requestSeq) return;
        state.loadedItems = all;
        state.totalRemote = all.length;
      } else {
        result = await Zepto.api.fetchProducts({
          limit: PAGE_SIZE,
          skip: state.skip,
          signal: state.activeController.signal,
        });
        if (mySeq !== state.requestSeq) return;
        state.loadedItems = reset
          ? result.products
          : [...state.loadedItems, ...result.products];
        state.totalRemote = result.total;
        state.skip += result.products.length;
      }

      renderCurrentList();
    } catch (err) {
      if (err.name === "AbortError" || mySeq !== state.requestSeq) return;
      Zepto.ui.renderStateCard(els.grid, {
        icon: "fa-triangle-exclamation",
        title: "Failed to load products",
        message: "We encountered a network issue while fetching products. Please try again.",
        actionText: "Retry",
        onAction: () => loadProducts(true),
      });
    }
  }

  async function populateCategories() {
    const { categorySelect } = getElements();
    if (!categorySelect) return;

    try {
      const categories = await Zepto.api.fetchCategories();
      categorySelect.innerHTML =
        `<option value="all">All Categories</option>` +
        categories
          .map(
            (cat) =>
              `<option value="${escapeHtml(cat.slug)}">${escapeHtml(cat.name)}</option>`
          )
          .join("");
      if (state.category !== "all") {
        categorySelect.value = state.category;
      }
    } catch {
      // Keep default "All Categories" option if categories fail
    }
  }

  function initProductsPage() {
    const els = getElements();
    if (!els.grid) return;

    Zepto.ui.bindProductGridEvents(els.grid);

    const initialQ = (getUrlParam("q") || "").trim();
    const initialCat = (getUrlParam("cat") || "all").trim();
    state.query = initialQ;
    state.category = initialCat || "all";

    if (els.searchInput && initialQ) {
      els.searchInput.value = initialQ;
      if (els.clearSearchBtn) els.clearSearchBtn.classList.add("visible");
    }

    const debouncedSearch = debounce(() => {
      if (!Zepto.analytics || !Zepto.analytics.isClarityActive()) {
        const url = new URL(window.location.href);
        if (state.query) {
          url.searchParams.set("q", state.query);
        } else {
          url.searchParams.delete("q");
        }
        window.history.replaceState({}, "", url);
      }
      syncSearchRobotsMeta();
      loadProducts(true);
    }, 320);

    syncSearchRobotsMeta();

    if (els.searchInput) {
      els.searchInput.addEventListener("input", () => {
        state.query = els.searchInput.value.trim();
        if (els.clearSearchBtn) {
          els.clearSearchBtn.classList.toggle("visible", els.searchInput.value.length > 0);
        }
        debouncedSearch();
      });
    }

    if (els.clearSearchBtn) {
      els.clearSearchBtn.addEventListener("click", () => {
        els.searchInput.value = "";
        state.query = "";
        els.clearSearchBtn.classList.remove("visible");
        const navSearch = document.getElementById("global-search-input");
        const navClear = document.getElementById("global-search-clear");
        if (navSearch) navSearch.value = "";
        if (navClear) navClear.classList.remove("visible");
        const url = new URL(window.location.href);
        url.searchParams.delete("q");
        window.history.replaceState({}, "", url);
        syncSearchRobotsMeta();
        loadProducts(true);
        els.searchInput.focus();
      });
    }

    if (els.categorySelect) {
      els.categorySelect.addEventListener("change", () => {
        state.category = els.categorySelect.value;
        if (Zepto.analytics) {
          Zepto.analytics.trackFilterApplied("category", state.category, "products");
          if (state.category !== "all") {
            const label = els.categorySelect.options[els.categorySelect.selectedIndex]?.textContent;
            Zepto.analytics.trackCategorySelected(state.category, label, "products_filter");
          }
        }
        loadProducts(true);
      });
    }

    if (els.sortSelect) {
      els.sortSelect.addEventListener("change", () => {
        const previousSort = state.sort;
        state.sort = els.sortSelect.value;
        if (Zepto.analytics) {
          Zepto.analytics.trackSortApplied(state.sort, "products");
        }
        if (!state.query && state.category === "all" && previousSort === "relevance" && state.sort !== "relevance") {
          loadProducts(true);
        } else {
          renderCurrentList();
        }
      });
    }

    if (els.inStockCheckbox) {
      els.inStockCheckbox.addEventListener("change", () => {
        state.inStockOnly = els.inStockCheckbox.checked;
        if (Zepto.analytics) {
          Zepto.analytics.trackFilterApplied("in_stock_only", String(state.inStockOnly), "products");
        }
        if (!state.query && state.category === "all" && state.inStockOnly && state.loadedItems.length < state.totalRemote) {
          loadProducts(true);
        } else {
          renderCurrentList();
        }
      });
    }

    if (els.loadMoreBtn) {
      els.loadMoreBtn.addEventListener("click", async () => {
        const isDefaultBrowse = !state.query && state.category === "all" && state.sort === "relevance" && !state.inStockOnly;
        if (isDefaultBrowse) {
          els.loadMoreBtn.disabled = true;
          els.loadMoreBtn.textContent = "Loading...";
          await loadProducts(false);
        } else {
          state.visibleSliceCount += PAGE_SIZE;
          renderCurrentList();
        }
      });
    }

    populateCategories();
    loadProducts(true);
  }

  document.addEventListener("DOMContentLoaded", initProductsPage);
})(window);
