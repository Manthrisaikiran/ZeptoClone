(function (window) {
  "use strict";

  const Zepto = (window.Zepto = window.Zepto || {});
  const { STORAGE_KEYS, IMAGE_FALLBACK } = Zepto.config;
  const {
    escapeHtml,
    sanitizeImageUrl,
    formatINR,
    safeStorageGet,
    safeStorageSet,
    showToast,
    confirmDialog,
  } = Zepto.utils;

  function normalizeStoredWishlistItem(raw) {
    if (!raw || typeof raw !== "object") return null;
    const id = Number(raw.id);
    if (!Number.isFinite(id) || id <= 0) return null;
    const price = Math.max(1, Math.round(Number(raw.price || 0)));
    const mrp = Math.max(price, Math.round(Number(raw.mrp || price)));
    const stock = Math.max(0, Math.floor(Number(raw.stock ?? 50)));
    return {
      id,
      title: String(raw.title || "Product"),
      brand: String(raw.brand || "Zepto Select"),
      category: String(raw.category || "general"),
      price,
      mrp,
      discountPercentage: Math.max(0, Math.round(Number(raw.discountPercentage || 0))),
      rating: Number(Number(raw.rating || 4.5).toFixed(1)),
      stock,
      thumbnail: sanitizeImageUrl(raw.thumbnail || raw.img),
      deliveryMinutes: 5 + (id % 6),
    };
  }

  function getItems() {
    const rawList = safeStorageGet(STORAGE_KEYS.WISHLIST, []);
    if (!Array.isArray(rawList)) return [];
    const seen = new Map();
    rawList.forEach((entry) => {
      const item = normalizeStoredWishlistItem(entry);
      if (item && !seen.has(item.id)) {
        seen.set(item.id, item);
      }
    });
    return Array.from(seen.values());
  }

  function saveItems(items) {
    safeStorageSet(STORAGE_KEYS.WISHLIST, items);
    updateWishlistBadge();
  }

  function has(productId) {
    const id = Number(productId);
    return getItems().some((item) => item.id === id);
  }

  function toggle(product) {
    if (!product || !product.id) return false;
    const items = getItems();
    const id = Number(product.id);
    const index = items.findIndex((item) => item.id === id);
    let added = false;

    if (index === -1) {
      const normalized = normalizeStoredWishlistItem(product);
      if (normalized) {
        items.push(normalized);
        added = true;
      }
    } else {
      items.splice(index, 1);
      added = false;
    }

    saveItems(items);
    if (Zepto.analytics) {
      if (added) {
        Zepto.analytics.trackAddToWishlist(product);
      } else {
        Zepto.analytics.trackRemoveFromWishlist(product);
      }
    }
    return added;
  }

  function remove(productId) {
    const id = Number(productId);
    const existing = getItems();
    const removed = existing.find((item) => item.id === id);
    const items = existing.filter((item) => item.id !== id);
    saveItems(items);
    if (removed && Zepto.analytics) {
      Zepto.analytics.trackRemoveFromWishlist(removed);
    }
  }

  function clearAll() {
    const existing = getItems();
    try {
      localStorage.removeItem(STORAGE_KEYS.WISHLIST);
    } catch {
      saveItems([]);
    }
    updateWishlistBadge();
    if (existing.length && Zepto.analytics) {
      existing.forEach((item) => Zepto.analytics.trackRemoveFromWishlist(item));
    }
  }

  function updateWishlistBadge() {
    const count = getItems().length;
    const badge = document.getElementById("wishlist-count");
    if (!badge) return;
    badge.textContent = String(count);
    badge.classList.toggle("empty", count === 0);
  }

  /* ==========================================
     WISHLIST PAGE RENDERER (wishlist.html)
  ========================================== */
  function renderWishlistPage() {
    const grid = document.getElementById("wishlist-grid");
    if (!grid) return;

    const items = getItems();
    const clearBtn = document.getElementById("clear-wishlist-btn");
    const countText = document.getElementById("wishlist-subtitle");

    if (clearBtn) {
      clearBtn.style.display = items.length ? "inline-flex" : "none";
    }
    if (countText) {
      countText.textContent = items.length
        ? `${items.length} saved ${items.length === 1 ? "item" : "items"}`
        : "Save your favorite items for quick re-ordering";
    }

    if (!items.length) {
      Zepto.ui.renderStateCard(grid, {
        icon: "fa-heart",
        title: "Your wishlist is empty",
        message: "Tap the heart icon on any product to save it here and move it to your cart whenever you're ready.",
        actionText: "Explore Products",
        actionHref: "./products.html",
      });
      return;
    }

    grid.innerHTML = items
      .map(
        (item) => `
        <article class="product-card" data-id="${item.id}">
          <div class="product-media">
            ${
              item.discountPercentage > 0
                ? `<span class="discount-badge">${item.discountPercentage}% OFF</span>`
                : ""
            }
            <button type="button" class="product-img-btn" data-wish-action="details" data-id="${item.id}">
              <img
                src="${escapeHtml(item.thumbnail)}"
                alt="${escapeHtml(item.title)}"
                width="240"
                height="180"
                loading="lazy"
                onerror="this.onerror=null;this.src='${IMAGE_FALLBACK}';"
              >
            </button>
          </div>
          <div class="product-body">
            <div class="product-meta-top">
              <span class="eta-pill"><i class="fa-solid fa-bolt" aria-hidden="true"></i> ${
                item.deliveryMinutes
              } mins</span>
              <span class="rating-pill"><i class="fa-solid fa-star" aria-hidden="true"></i> ${
                item.rating
              }</span>
            </div>
            <h3 class="product-title" data-wish-action="details" data-id="${item.id}">${escapeHtml(
          item.title
        )}</h3>
            <p class="product-brand">${escapeHtml(item.brand)}</p>
            <div class="price-group" style="margin-top:0.2rem;">
              <span class="price-now">${formatINR(item.price)}</span>
              ${
                item.mrp > item.price
                  ? `<span class="price-mrp">${formatINR(item.mrp)}</span>`
                  : ""
              }
            </div>
            <div class="wishlist-card-actions">
              <button type="button" class="btn-green" data-wish-action="move-to-cart" data-id="${
                item.id
              }" ${item.stock <= 0 ? "disabled" : ""}>
                <i class="fa-solid fa-cart-plus" aria-hidden="true"></i>
                ${item.stock <= 0 ? "Out of Stock" : "Move to Cart"}
              </button>
              <button type="button" class="btn-danger-outline" data-wish-action="remove" data-id="${
                item.id
              }">
                <i class="fa-solid fa-xmark" aria-hidden="true"></i> Remove
              </button>
            </div>
          </div>
        </article>
      `
      )
      .join("");
  }

  function initWishlistPage() {
    const grid = document.getElementById("wishlist-grid");
    if (!grid) return;

    renderWishlistPage();

    grid.addEventListener("click", (e) => {
      const actionEl = e.target.closest("[data-wish-action]");
      if (!actionEl) return;

      const action = actionEl.dataset.wishAction;
      const id = Number(actionEl.dataset.id);
      const item = getItems().find((entry) => entry.id === id);

      if (action === "details") {
        Zepto.ui.openProductModal(id);
      } else if (action === "remove") {
        remove(id);
        showToast("Removed from wishlist", "info");
        renderWishlistPage();
      } else if (action === "move-to-cart" && item && Zepto.cart) {
        const res = Zepto.cart.addItem(item, 1);
        if (res.ok) {
          remove(id);
          showToast(`${item.title} moved to cart`, "success");
          renderWishlistPage();
        } else {
          showToast(res.reason || "Could not move to cart", "error");
        }
      }
    });

    const clearBtn = document.getElementById("clear-wishlist-btn");
    if (clearBtn) {
      clearBtn.addEventListener("click", async () => {
        const confirmed = await confirmDialog({
          title: "Clear Wishlist?",
          message: "Are you sure you want to remove all saved items from your wishlist?",
          confirmText: "Clear All",
          cancelText: "Cancel",
        });
        if (confirmed) {
          clearAll();
          showToast("Wishlist cleared", "info");
          renderWishlistPage();
        }
      });
    }
  }

  Zepto.wishlist = {
    getItems,
    has,
    toggle,
    remove,
    clearAll,
    updateWishlistBadge,
    renderWishlistPage,
  };

  document.addEventListener("DOMContentLoaded", () => {
    updateWishlistBadge();
    initWishlistPage();
  });
})(window);
