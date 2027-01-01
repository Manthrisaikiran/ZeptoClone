(function (window) {
  "use strict";

  const Zepto = (window.Zepto = window.Zepto || {});
  const { escapeHtml, formatINR, getUrlParam } = Zepto.utils;

  const state = {
    category: "groceries",
    products: [],
    sort: "relevance",
    maxPrice: 500000,
    maxPossiblePrice: 500000,
    inStockOnly: false,
    requestSeq: 0,
    activeController: null,
  };

  function getElements() {
    return {
      bannerImg: document.getElementById("category-banner-img"),
      bannerTitle: document.getElementById("category-banner-title"),
      bannerSubtitle: document.getElementById("category-banner-subtitle"),
      switcher: document.getElementById("category-switcher"),
      grid: document.getElementById("category-grid"),
      maxPriceInput: document.getElementById("max-price"),
      maxPriceVal: document.getElementById("max-price-val"),
      maxPriceCeiling: document.getElementById("max-price-ceiling"),
      inStockCheckbox: document.getElementById("inStock"),
      resetBtn: document.getElementById("reset-filters-btn"),
      sortRadios: document.querySelectorAll('input[name="sort"]'),
    };
  }

  function formatCategoryLabel(slug) {
    return String(slug || "groceries").replace(/-/g, " ");
  }

  function configurePriceSlider(products) {
    const els = getElements();
    if (!els.maxPriceInput) return;

    const highest = products.reduce((max, p) => Math.max(max, p.price), 0);
    const ceiling = Math.max(500, Math.ceil(highest / 500) * 500);
    state.maxPossiblePrice = ceiling;
    state.maxPrice = ceiling;

    els.maxPriceInput.min = "0";
    els.maxPriceInput.max = String(ceiling);
    els.maxPriceInput.step = String(Math.max(50, Math.round(ceiling / 50)));
    els.maxPriceInput.value = String(ceiling);

    if (els.maxPriceVal) els.maxPriceVal.textContent = formatINR(ceiling);
    if (els.maxPriceCeiling) els.maxPriceCeiling.textContent = formatINR(ceiling);
  }

  function applyFilters() {
    const els = getElements();
    if (!els.grid) return;

    let filtered = [...state.products];

    if (state.sort === "priceAsc") {
      filtered.sort((a, b) => a.price - b.price);
    } else if (state.sort === "priceDesc") {
      filtered.sort((a, b) => b.price - a.price);
    } else if (state.sort === "discount") {
      filtered.sort((a, b) => b.discountPercentage - a.discountPercentage);
    } else if (state.sort === "rating") {
      filtered.sort((a, b) => b.rating - a.rating);
    }

    filtered = filtered.filter((item) => item.price <= state.maxPrice);

    if (state.inStockOnly) {
      filtered = filtered.filter((item) => item.stock > 0);
    }

    if (!state.products.length) {
      Zepto.ui.renderStateCard(els.grid, {
        icon: "fa-box-open",
        title: "No products in this category",
        message: "Try selecting another category from the list above.",
        actionText: "Browse All Products",
        actionHref: "./products.html",
      });
      return;
    }

    if (!filtered.length) {
      Zepto.ui.renderStateCard(els.grid, {
        icon: "fa-filter",
        title: "No products match your filters",
        message: "Try raising the maximum price or turning off the In-Stock filter.",
        actionText: "Reset Filters",
        onAction: resetFilters,
      });
      return;
    }

    els.grid.innerHTML = filtered.map(Zepto.ui.renderProductCard).join("");
    if (Zepto.analytics) {
      Zepto.analytics.trackViewItemList(
        `category_${state.category}`,
        formatCategoryLabel(state.category),
        filtered
      );
    }
  }

  function resetFilters() {
    const els = getElements();
    state.sort = "relevance";
    state.inStockOnly = false;
    state.maxPrice = state.maxPossiblePrice;

    els.sortRadios.forEach((r) => {
      r.checked = r.value === "relevance";
    });
    if (els.inStockCheckbox) els.inStockCheckbox.checked = false;
    if (els.maxPriceInput) els.maxPriceInput.value = String(state.maxPossiblePrice);
    if (els.maxPriceVal) els.maxPriceVal.textContent = formatINR(state.maxPossiblePrice);

    applyFilters();
  }

  function updateCategoryHeader(slug, products) {
    const els = getElements();
    const label = formatCategoryLabel(slug);
    const titleLabel = label.replace(/\b\w/g, (c) => c.toUpperCase());

    document.title = `${titleLabel} — Category | Zepto Clone by Manthri Sai Kiran`;

    const crumbName = document.getElementById("breadcrumb-category-name");
    if (crumbName) crumbName.textContent = titleLabel;

    if (els.bannerTitle) els.bannerTitle.textContent = label;
    if (els.bannerSubtitle) {
      els.bannerSubtitle.textContent = `${products.length} ${
        products.length === 1 ? "product" : "products"
      } · Delivered in 10 minutes`;
    }
    if (els.bannerImg) {
      const thumb =
        (products[0] && products[0].thumbnail) ||
        Zepto.api.CATEGORY_THUMBNAILS[slug] ||
        Zepto.config.IMAGE_FALLBACK;
      els.bannerImg.src = thumb;
      els.bannerImg.alt = label;
    }
  }

  function highlightActivePill() {
    const els = getElements();
    if (!els.switcher) return;
    els.switcher.querySelectorAll(".cat-pill").forEach((pill) => {
      const active = pill.dataset.slug === state.category;
      pill.classList.toggle("active", active);
      if (active) {
        pill.setAttribute("aria-current", "page");
      } else {
        pill.removeAttribute("aria-current");
      }
    });
  }

  async function loadCategory(slug, pushUrl = false) {
    const els = getElements();
    if (!els.grid) return;

    state.category = slug || "groceries";
    if (pushUrl) {
      const url = new URL(window.location.href);
      url.searchParams.set("cat", state.category);
      window.history.pushState({ cat: state.category }, "", url);
    }

    highlightActivePill();

    if (state.activeController) {
      state.activeController.abort();
    }
    state.activeController = new AbortController();
    const mySeq = ++state.requestSeq;

    if (els.bannerTitle) els.bannerTitle.textContent = formatCategoryLabel(state.category);
    if (els.bannerSubtitle) els.bannerSubtitle.textContent = "Loading products...";
    Zepto.ui.renderSkeletonGrid(els.grid, 6);

    try {
      const { products } = await Zepto.api.fetchProductsByCategory(state.category, {
        signal: state.activeController.signal,
      });
      if (mySeq !== state.requestSeq) return;

      state.products = products;
      state.sort = "relevance";
      state.inStockOnly = false;
      els.sortRadios.forEach((r) => {
        r.checked = r.value === "relevance";
      });
      if (els.inStockCheckbox) els.inStockCheckbox.checked = false;

      configurePriceSlider(products);
      updateCategoryHeader(state.category, products);
      applyFilters();
    } catch (err) {
      if (err.name === "AbortError" || mySeq !== state.requestSeq) return;
      if (els.bannerSubtitle) els.bannerSubtitle.textContent = "Could not load category";
      Zepto.ui.renderStateCard(els.grid, {
        icon: "fa-triangle-exclamation",
        title: "Failed to load category",
        message: "Please check your connection and try again.",
        actionText: "Retry",
        onAction: () => loadCategory(state.category, false),
      });
    }
  }

  async function loadCategorySwitcher() {
    const els = getElements();
    if (!els.switcher) return;

    try {
      const categories = await Zepto.api.fetchCategories();
      els.switcher.innerHTML = categories
        .map(
          (cat) => `
          <button
            type="button"
            class="cat-pill ${cat.slug === state.category ? "active" : ""}"
            data-slug="${escapeHtml(cat.slug)}"
          >${escapeHtml(cat.name)}</button>
        `
        )
        .join("");

      els.switcher.addEventListener("click", (e) => {
        const pill = e.target.closest(".cat-pill");
        if (!pill) return;
        const nextSlug = pill.dataset.slug;
        if (nextSlug && nextSlug !== state.category) {
          if (Zepto.analytics) {
            Zepto.analytics.trackCategorySelected(nextSlug, pill.textContent.trim(), "category_switcher");
          }
          loadCategory(nextSlug, true);
        }
      });
    } catch {
      // Switcher is optional enhancement; main category still loads
    }
  }

  function initCategoryPage() {
    const els = getElements();
    if (!els.grid) return;

    Zepto.ui.bindProductGridEvents(els.grid);

    const urlCat = (getUrlParam("cat") || "").trim();
    const fallbackCat = sessionStorage.getItem("clickedCategory") || "groceries";
    state.category = urlCat || fallbackCat;

    if (!urlCat) {
      const url = new URL(window.location.href);
      url.searchParams.set("cat", state.category);
      window.history.replaceState({ cat: state.category }, "", url);
    }

    els.sortRadios.forEach((radio) => {
      radio.addEventListener("change", () => {
        if (radio.checked) {
          state.sort = radio.value;
          if (Zepto.analytics) {
            Zepto.analytics.trackSortApplied(state.sort, "category");
          }
          applyFilters();
        }
      });
    });

    if (els.maxPriceInput) {
      els.maxPriceInput.addEventListener("input", () => {
        state.maxPrice = Number(els.maxPriceInput.value);
        if (els.maxPriceVal) els.maxPriceVal.textContent = formatINR(state.maxPrice);
        applyFilters();
      });
      els.maxPriceInput.addEventListener("change", () => {
        if (Zepto.analytics) {
          Zepto.analytics.trackFilterApplied("max_price_inr", String(state.maxPrice), "category");
        }
      });
    }

    if (els.inStockCheckbox) {
      els.inStockCheckbox.addEventListener("change", () => {
        state.inStockOnly = els.inStockCheckbox.checked;
        if (Zepto.analytics) {
          Zepto.analytics.trackFilterApplied("in_stock_only", String(state.inStockOnly), "category");
        }
        applyFilters();
      });
    }

    if (els.resetBtn) {
      els.resetBtn.addEventListener("click", resetFilters);
    }

    window.addEventListener("popstate", () => {
      const nextCat = getUrlParam("cat") || "groceries";
      loadCategory(nextCat, false);
    });

    loadCategorySwitcher();
    loadCategory(state.category, false);
  }

  document.addEventListener("DOMContentLoaded", initCategoryPage);
})(window);
