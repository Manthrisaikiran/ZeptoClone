(function (window) {
  "use strict";

  const Zepto = (window.Zepto = window.Zepto || {});

  Zepto.config = {
    USD_TO_INR: 85,
    FREE_DELIVERY_THRESHOLD: 149,
    DELIVERY_FEE: 25,
    PLATFORM_FEE: 5,
    STORAGE_KEYS: {
      CART: "cartItems",
      WISHLIST: "wishlistItems",
      LOCATION: "userLocation",
    },
    IMAGE_FALLBACK:
      "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='180' viewBox='0 0 240 180'%3E%3Crect width='240' height='180' rx='12' fill='%23f3ecff'/%3E%3Ctext x='120' y='96' text-anchor='middle' font-family='sans-serif' font-size='14' fill='%235b08c6'%3EImage Unavailable%3C/text%3E%3C/svg%3E",
  };

  const productCache = new Map();

  function escapeHtml(value) {
    if (value === null || value === undefined) return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitizeImageUrl(url) {
    if (typeof url !== "string" || !url.trim()) {
      return Zepto.config.IMAGE_FALLBACK;
    }
    const trimmed = url.trim();
    if (
      trimmed.startsWith("https://") ||
      trimmed.startsWith("./") ||
      trimmed.startsWith("../") ||
      trimmed.startsWith("/") ||
      trimmed.startsWith("data:image/")
    ) {
      return trimmed;
    }
    return Zepto.config.IMAGE_FALLBACK;
  }

  function formatINR(amount) {
    const num = Math.round(Number(amount) || 0);
    return `₹${num.toLocaleString("en-IN")}`;
  }

  function normalizeApiProduct(raw) {
    if (!raw || typeof raw !== "object") return null;
    const id = Number(raw.id);
    if (!Number.isFinite(id) || id <= 0) return null;

    const mrp = Math.max(1, Math.round(Number(raw.price || 0) * Zepto.config.USD_TO_INR));
    const discountPercentage = Math.max(
      0,
      Math.min(95, Math.round(Number(raw.discountPercentage || 0)))
    );
    const price = Math.max(1, Math.round(mrp * (1 - discountPercentage / 100)));
    const stock = Math.max(0, Math.floor(Number(raw.stock ?? 0)));
    const rating = Number(Number(raw.rating || 0).toFixed(1));
    const thumbnail = sanitizeImageUrl(raw.thumbnail || (Array.isArray(raw.images) ? raw.images[0] : ""));
    const images = Array.isArray(raw.images) && raw.images.length
      ? raw.images.map(sanitizeImageUrl)
      : [thumbnail];

    const normalized = {
      id,
      title: String(raw.title || "Untitled Product"),
      description: String(raw.description || "Freshly stocked and delivered in minutes."),
      category: String(raw.category || "general"),
      brand: String(raw.brand || "Zepto Select"),
      mrp,
      price,
      discountPercentage,
      rating,
      stock,
      thumbnail,
      images,
      deliveryMinutes: 5 + (id % 6),
    };

    productCache.set(id, normalized);
    return normalized;
  }

  function getCachedProduct(id) {
    return productCache.get(Number(id)) || null;
  }

  function safeStorageGet(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      const parsed = JSON.parse(raw);
      return parsed ?? fallback;
    } catch {
      return fallback;
    }
  }

  function safeStorageSet(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  function debounce(fn, delay = 300) {
    let timerId = null;
    return function debounced(...args) {
      clearTimeout(timerId);
      timerId = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  function getUrlParam(name) {
    const params = new URLSearchParams(window.location.search);
    return params.get(name);
  }

  function ensureToastContainer() {
    let container = document.getElementById("toast-container");
    if (!container) {
      container = document.createElement("div");
      container.id = "toast-container";
      container.className = "toast-container";
      container.setAttribute("data-clarity-mask", "true");
      container.setAttribute("aria-live", "polite");
      document.body.appendChild(container);
    }
    return container;
  }

  function showToast(message, type = "info") {
    const container = ensureToastContainer();
    const toast = document.createElement("div");
    toast.className = `toast ${type}`;
    const iconClass =
      type === "success"
        ? "fa-circle-check"
        : type === "error"
        ? "fa-circle-exclamation"
        : "fa-circle-info";
    toast.innerHTML = `<i class="fa-solid ${iconClass}" aria-hidden="true"></i><span>${escapeHtml(
      message
    )}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, 2800);
  }

  function confirmDialog({
    title = "Confirm Action",
    message = "Are you sure?",
    confirmText = "Confirm",
    cancelText = "Cancel",
  }) {
    return new Promise((resolve) => {
      let backdrop = document.getElementById("confirm-modal");
      if (!backdrop) {
        backdrop = document.createElement("div");
        backdrop.id = "confirm-modal";
        backdrop.className = "modal-backdrop";
        backdrop.setAttribute("role", "dialog");
        backdrop.setAttribute("aria-modal", "true");
        backdrop.setAttribute("aria-labelledby", "confirm-modal-title");
        backdrop.innerHTML = `
          <div class="modal-dialog modal-sm">
            <button type="button" class="modal-close" id="confirm-close-btn" aria-label="Close dialog">
              <i class="fa-solid fa-xmark"></i>
            </button>
            <h2 id="confirm-modal-title"></h2>
            <p id="confirm-modal-message" style="margin-top:0.5rem;font-size:0.9rem;color:var(--text-secondary);"></p>
            <div class="confirm-actions">
              <button type="button" class="btn-secondary" id="confirm-cancel-btn"></button>
              <button type="button" class="btn-primary" id="confirm-ok-btn"></button>
            </div>
          </div>
        `;
        document.body.appendChild(backdrop);
      }

      const titleEl = document.getElementById("confirm-modal-title");
      const msgEl = document.getElementById("confirm-modal-message");
      const okBtn = document.getElementById("confirm-ok-btn");
      const cancelBtn = document.getElementById("confirm-cancel-btn");
      const closeBtn = document.getElementById("confirm-close-btn");

      titleEl.textContent = title;
      msgEl.textContent = message;
      okBtn.textContent = confirmText;
      cancelBtn.textContent = cancelText;

      const cleanup = (result) => {
        backdrop.classList.remove("open");
        okBtn.removeEventListener("click", onOk);
        cancelBtn.removeEventListener("click", onCancel);
        closeBtn.removeEventListener("click", onCancel);
        backdrop.removeEventListener("click", onBackdrop);
        document.removeEventListener("keydown", onKey);
        resolve(result);
      };

      const onOk = () => cleanup(true);
      const onCancel = () => cleanup(false);
      const onBackdrop = (e) => {
        if (e.target === backdrop) cleanup(false);
      };
      const onKey = (e) => {
        if (e.key === "Escape") cleanup(false);
      };

      okBtn.addEventListener("click", onOk);
      cancelBtn.addEventListener("click", onCancel);
      closeBtn.addEventListener("click", onCancel);
      backdrop.addEventListener("click", onBackdrop);
      document.addEventListener("keydown", onKey);

      backdrop.classList.add("open");
      cancelBtn.focus();
    });
  }

  Zepto.utils = {
    escapeHtml,
    sanitizeImageUrl,
    formatINR,
    normalizeApiProduct,
    getCachedProduct,
    safeStorageGet,
    safeStorageSet,
    debounce,
    getUrlParam,
    showToast,
    confirmDialog,
  };

  /* ==========================================
     SHARED UI COMPONENTS & PRODUCT MODAL
  ========================================== */
  function getStockInfo(stock) {
    if (stock <= 0) {
      return { cls: "out-stock", label: "Out of stock" };
    }
    if (stock <= 5) {
      return { cls: "low-stock", label: `Only ${stock} left` };
    }
    return { cls: "in-stock", label: `In stock (${stock})` };
  }

  function renderProductCard(product) {
    const qty = Zepto.cart ? Zepto.cart.getItemQuantity(product.id) : 0;
    const wishlisted = Zepto.wishlist ? Zepto.wishlist.has(product.id) : false;
    const stockInfo = getStockInfo(product.stock);
    const outOfStock = product.stock <= 0;

    return `
      <article class="product-card" data-product-id="${product.id}">
        <div class="product-media">
          ${
            product.discountPercentage > 0
              ? `<span class="discount-badge">${product.discountPercentage}% OFF</span>`
              : ""
          }
          <button
            type="button"
            class="wishlist-btn ${wishlisted ? "active" : ""}"
            data-action="toggle-wishlist"
            data-id="${product.id}"
            aria-label="${wishlisted ? "Remove from wishlist" : "Add to wishlist"}"
            aria-pressed="${wishlisted ? "true" : "false"}"
          >
            <i class="fa-${wishlisted ? "solid" : "regular"} fa-heart" aria-hidden="true"></i>
          </button>
          <button type="button" class="product-img-btn" data-action="open-details" data-id="${product.id}">
            <img
              src="${escapeHtml(product.thumbnail)}"
              alt="${escapeHtml(product.title)}"
              width="240"
              height="180"
              loading="lazy"
              onerror="this.onerror=null;this.src='${Zepto.config.IMAGE_FALLBACK}';"
            >
          </button>
        </div>
        <div class="product-body">
          <div class="product-meta-top">
            <span class="eta-pill"><i class="fa-solid fa-bolt" aria-hidden="true"></i> ${product.deliveryMinutes} mins</span>
            <span class="rating-pill" aria-label="Rating ${product.rating} out of 5">
              <i class="fa-solid fa-star" aria-hidden="true"></i> ${product.rating}
            </span>
          </div>
          <h3 class="product-title" data-action="open-details" data-id="${product.id}">${escapeHtml(product.title)}</h3>
          <p class="product-brand">${escapeHtml(product.brand)}</p>
          <p class="stock-text ${stockInfo.cls}">${stockInfo.label}</p>
          <div class="product-footer">
            <div class="price-group">
              <span class="price-now">${formatINR(product.price)}</span>
              ${
                product.mrp > product.price
                  ? `<span class="price-mrp">${formatINR(product.mrp)}</span>`
                  : ""
              }
            </div>
            ${renderActionControl(product, qty, outOfStock)}
          </div>
        </div>
      </article>
    `;
  }

  function renderActionControl(product, qty, outOfStock) {
    if (outOfStock) {
      return `<button type="button" class="btn-add" disabled>Sold Out</button>`;
    }
    if (qty > 0) {
      return `
        <div class="qty-stepper" aria-label="Quantity selector">
          <button type="button" class="qty-btn" data-action="decrement" data-id="${product.id}" aria-label="Decrease quantity">−</button>
          <span class="qty-val">${qty}</span>
          <button type="button" class="qty-btn" data-action="increment" data-id="${product.id}" ${
        qty >= product.stock ? "disabled" : ""
      } aria-label="Increase quantity">+</button>
        </div>
      `;
    }
    return `<button type="button" class="btn-add" data-action="add" data-id="${product.id}">Add</button>`;
  }

  function refreshAllProductCards() {
    document.querySelectorAll(".product-card[data-product-id]").forEach((card) => {
      const id = Number(card.dataset.productId);
      const product = getCachedProduct(id);
      if (!product) return;

      const qty = Zepto.cart ? Zepto.cart.getItemQuantity(id) : 0;
      const wishlisted = Zepto.wishlist ? Zepto.wishlist.has(id) : false;

      const footer = card.querySelector(".product-footer");
      const existingAction = footer?.querySelector(".btn-add, .qty-stepper");
      if (existingAction) {
        const wrapper = document.createElement("div");
        wrapper.innerHTML = renderActionControl(product, qty, product.stock <= 0);
        existingAction.replaceWith(wrapper.firstElementChild);
      }

      const wishBtn = card.querySelector(".wishlist-btn");
      if (wishBtn) {
        wishBtn.classList.toggle("active", wishlisted);
        wishBtn.setAttribute("aria-pressed", wishlisted ? "true" : "false");
        wishBtn.setAttribute(
          "aria-label",
          wishlisted ? "Remove from wishlist" : "Add to wishlist"
        );
        const icon = wishBtn.querySelector("i");
        if (icon) {
          icon.className = `fa-${wishlisted ? "solid" : "regular"} fa-heart`;
        }
      }
    });
  }

  function renderSkeletonGrid(container, count = 8) {
    if (!container) return;
    container.innerHTML = Array.from({ length: count })
      .map(
        () => `
        <div class="skeleton-card" aria-hidden="true">
          <div class="skeleton skeleton-img"></div>
          <div class="skeleton skeleton-line short"></div>
          <div class="skeleton skeleton-line"></div>
          <div class="skeleton skeleton-line short"></div>
          <div class="skeleton-row">
            <div class="skeleton skeleton-line" style="width:64px;height:20px;"></div>
            <div class="skeleton skeleton-btn"></div>
          </div>
        </div>
      `
      )
      .join("");
  }

  function renderStateCard(container, { icon = "fa-box-open", title, message, actionText, actionHref, onAction }) {
    if (!container) return;
    const actionBtnHtml = actionHref
      ? `<a href="${escapeHtml(actionHref)}" class="btn-primary">${escapeHtml(actionText)}</a>`
      : actionText
      ? `<button type="button" class="btn-primary" id="state-action-btn">${escapeHtml(actionText)}</button>`
      : "";

    container.innerHTML = `
      <div class="state-card">
        <div class="state-icon"><i class="fa-solid ${escapeHtml(icon)}" aria-hidden="true"></i></div>
        <h3>${escapeHtml(title)}</h3>
        <p>${escapeHtml(message)}</p>
        ${actionBtnHtml}
      </div>
    `;

    if (onAction && !actionHref) {
      const btn = container.querySelector("#state-action-btn");
      if (btn) btn.addEventListener("click", onAction);
    }
  }

  function bindProductGridEvents(container, callbacks = {}) {
    if (!container || container.dataset.eventsBound === "true") return;
    container.dataset.eventsBound = "true";

    const handleAction = (target) => {
      const actionEl = target.closest("[data-action]");
      if (!actionEl) return;

      const action = actionEl.dataset.action;
      const id = Number(actionEl.dataset.id);
      const product = getCachedProduct(id);

      if (action === "open-details") {
        if (product && Zepto.analytics) {
          const listId = container.id || "product_grid";
          Zepto.analytics.trackSelectItem(product, listId, listId.replace(/-/g, " "));
        }
        openProductModal(product || id);
        return;
      }

      if (!product) return;

      if (action === "toggle-wishlist" && Zepto.wishlist) {
        const added = Zepto.wishlist.toggle(product);
        refreshAllProductCards();
        showToast(
          added ? "Added to your wishlist" : "Removed from wishlist",
          added ? "success" : "info"
        );
        if (callbacks.onWishlistChange) callbacks.onWishlistChange(product, added);
      } else if (action === "add" && Zepto.cart) {
        const res = Zepto.cart.addItem(product, 1);
        refreshAllProductCards();
        if (res.ok) {
          showToast(`${product.title} added to cart`, "success");
        } else {
          showToast(res.reason || "Cannot add item", "error");
        }
        if (callbacks.onCartChange) callbacks.onCartChange();
      } else if (action === "increment" && Zepto.cart) {
        const res = Zepto.cart.increment(id);
        refreshAllProductCards();
        if (!res.ok) {
          showToast(res.reason || "Maximum stock reached", "error");
        }
        if (callbacks.onCartChange) callbacks.onCartChange();
      } else if (action === "decrement" && Zepto.cart) {
        Zepto.cart.decrement(id);
        refreshAllProductCards();
        if (callbacks.onCartChange) callbacks.onCartChange();
      }
    };

    container.addEventListener("click", (e) => handleAction(e.target));
    container.addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.key === " ") && e.target.closest("[data-action='open-details']")) {
        e.preventDefault();
        handleAction(e.target);
      }
    });
  }

  /* ==========================================
     PRODUCT DETAILS MODAL
  ========================================== */
  let activeModalProduct = null;
  let activeModalQty = 1;

  function ensureProductModal() {
    let backdrop = document.getElementById("product-modal");
    if (backdrop) return backdrop;

    backdrop = document.createElement("div");
    backdrop.id = "product-modal";
    backdrop.className = "modal-backdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-labelledby", "pm-modal-title");
    backdrop.innerHTML = `
      <div class="modal-dialog">
        <button type="button" class="modal-close" id="pm-close-btn" aria-label="Close product details">
          <i class="fa-solid fa-xmark"></i>
        </button>
        <div id="pm-body"></div>
      </div>
    `;
    document.body.appendChild(backdrop);

    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeProductModal();
    });
    backdrop.querySelector("#pm-close-btn").addEventListener("click", closeProductModal);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && backdrop.classList.contains("open")) {
        closeProductModal();
      }
    });

    return backdrop;
  }

  function closeProductModal() {
    const backdrop = document.getElementById("product-modal");
    if (backdrop) backdrop.classList.remove("open");
    activeModalProduct = null;
    if (Zepto.analytics) Zepto.analytics.resetViewItemLock();
  }

  async function openProductModal(productOrId) {
    const backdrop = ensureProductModal();
    const bodyEl = document.getElementById("pm-body");
    backdrop.classList.add("open");

    let product = typeof productOrId === "object" ? productOrId : getCachedProduct(productOrId);
    if (!product && Zepto.api) {
      bodyEl.innerHTML = `<p style="padding:2rem;text-align:center;">Loading product details...</p>`;
      try {
        product = await Zepto.api.fetchProductById(productOrId);
      } catch {
        bodyEl.innerHTML = `<p style="padding:2rem;text-align:center;color:var(--red-600);">Unable to load product details right now.</p>`;
        return;
      }
    }
    if (!product) return;

    activeModalProduct = product;
    const inCartQty = Zepto.cart ? Zepto.cart.getItemQuantity(product.id) : 0;
    const maxAllowedToAdd = Math.max(0, product.stock - inCartQty);
    activeModalQty = maxAllowedToAdd > 0 ? 1 : 0;

    if (Zepto.analytics) {
      Zepto.analytics.trackViewItem(product);
    }

    renderProductModalContent();
    backdrop.querySelector("#pm-close-btn").focus();
  }

  function renderProductModalContent() {
    const product = activeModalProduct;
    if (!product) return;
    const bodyEl = document.getElementById("pm-body");
    const wishlisted = Zepto.wishlist ? Zepto.wishlist.has(product.id) : false;
    const inCartQty = Zepto.cart ? Zepto.cart.getItemQuantity(product.id) : 0;
    const stockInfo = getStockInfo(product.stock);
    const outOfStock = product.stock <= 0;

    bodyEl.innerHTML = `
      <div class="pm-grid">
        <div class="pm-gallery">
          <div class="pm-main-img-wrap">
            <img id="pm-main-img" src="${escapeHtml(product.images[0] || product.thumbnail)}" alt="${escapeHtml(
      product.title
    )}" onerror="this.onerror=null;this.src='${Zepto.config.IMAGE_FALLBACK}';">
          </div>
          ${
            product.images.length > 1
              ? `<div class="pm-thumbs">
                  ${product.images
                    .map(
                      (img, idx) => `
                    <button type="button" class="pm-thumb-btn ${idx === 0 ? "active" : ""}" data-img="${escapeHtml(
                        img
                      )}" aria-label="View image ${idx + 1}">
                      <img src="${escapeHtml(img)}" alt="" onerror="this.onerror=null;this.src='${
                        Zepto.config.IMAGE_FALLBACK
                      }';">
                    </button>
                  `
                    )
                    .join("")}
                </div>`
              : ""
          }
        </div>
        <div class="pm-info">
          <span class="pm-category">${escapeHtml(product.category.replace(/-/g, " "))}</span>
          <h2 class="pm-title" id="pm-modal-title">${escapeHtml(product.title)}</h2>
          <div class="pm-brand-rating">
            <span>Brand: <strong>${escapeHtml(product.brand)}</strong></span>
            <span class="rating-pill"><i class="fa-solid fa-star" aria-hidden="true"></i> ${product.rating}</span>
            <span class="eta-pill"><i class="fa-solid fa-bolt" aria-hidden="true"></i> ${
              product.deliveryMinutes
            } mins</span>
          </div>
          <div class="pm-price-box">
            <span class="pm-price-now">${formatINR(product.price)}</span>
            ${
              product.mrp > product.price
                ? `<span class="pm-price-mrp">${formatINR(product.mrp)}</span>`
                : ""
            }
            ${
              product.discountPercentage > 0
                ? `<span class="pm-discount">${product.discountPercentage}% OFF</span>`
                : ""
            }
          </div>
          <p class="stock-text ${stockInfo.cls}">${stockInfo.label}${
      inCartQty > 0 ? ` · ${inCartQty} currently in cart` : ""
    }</p>
          <p class="pm-desc">${escapeHtml(product.description)}</p>
          <div class="pm-actions">
            <div class="pm-qty-wrap" aria-label="Select quantity">
              <button type="button" id="pm-qty-dec" ${outOfStock || activeModalQty <= 1 ? "disabled" : ""} aria-label="Decrease quantity">−</button>
              <span id="pm-qty-val">${outOfStock ? 0 : activeModalQty}</span>
              <button type="button" id="pm-qty-inc" ${
                outOfStock || inCartQty + activeModalQty >= product.stock ? "disabled" : ""
              } aria-label="Increase quantity">+</button>
            </div>
            <button type="button" class="btn-green" id="pm-add-btn" ${
              outOfStock || inCartQty >= product.stock ? "disabled" : ""
            }>
              <i class="fa-solid fa-cart-plus" aria-hidden="true"></i>
              ${outOfStock ? "Out of Stock" : inCartQty >= product.stock ? "Max Stock in Cart" : "Add to Cart"}
            </button>
            <button type="button" class="btn-secondary" id="pm-wish-btn">
              <i class="fa-${wishlisted ? "solid" : "regular"} fa-heart" style="${
      wishlisted ? "color:var(--pink-500);" : ""
    }" aria-hidden="true"></i>
              ${wishlisted ? "Wishlisted" : "Wishlist"}
            </button>
          </div>
        </div>
      </div>
    `;

    bodyEl.querySelectorAll(".pm-thumb-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        bodyEl.querySelectorAll(".pm-thumb-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        const mainImg = document.getElementById("pm-main-img");
        if (mainImg) mainImg.src = btn.dataset.img;
      });
    });

    const decBtn = document.getElementById("pm-qty-dec");
    const incBtn = document.getElementById("pm-qty-inc");
    const addBtn = document.getElementById("pm-add-btn");
    const wishBtn = document.getElementById("pm-wish-btn");

    if (decBtn) {
      decBtn.addEventListener("click", () => {
        if (activeModalQty > 1) {
          activeModalQty--;
          renderProductModalContent();
        }
      });
    }

    if (incBtn) {
      incBtn.addEventListener("click", () => {
        const currentInCart = Zepto.cart ? Zepto.cart.getItemQuantity(product.id) : 0;
        if (currentInCart + activeModalQty < product.stock) {
          activeModalQty++;
          renderProductModalContent();
        }
      });
    }

    if (addBtn) {
      addBtn.addEventListener("click", () => {
        if (!Zepto.cart || activeModalQty <= 0) return;
        const res = Zepto.cart.addItem(product, activeModalQty);
        refreshAllProductCards();
        if (Zepto.cart.renderCartPage) Zepto.cart.renderCartPage();
        if (res.ok) {
          showToast(`Added ${activeModalQty} × ${product.title} to cart`, "success");
          const nowInCart = Zepto.cart.getItemQuantity(product.id);
          activeModalQty = nowInCart < product.stock ? 1 : 0;
          renderProductModalContent();
        } else {
          showToast(res.reason || "Cannot add more", "error");
        }
      });
    }

    if (wishBtn) {
      wishBtn.addEventListener("click", () => {
        if (!Zepto.wishlist) return;
        const added = Zepto.wishlist.toggle(product);
        refreshAllProductCards();
        if (Zepto.wishlist.renderWishlistPage) Zepto.wishlist.renderWishlistPage();
        showToast(
          added ? "Added to your wishlist" : "Removed from wishlist",
          added ? "success" : "info"
        );
        renderProductModalContent();
      });
    }
  }

  /* ==========================================
     GLOBAL NAVBAR SEARCH (DEBOUNCED + ABORTABLE)
  ========================================== */
  function initGlobalSearch() {
    const form = document.getElementById("global-search-form");
    const input = document.getElementById("global-search-input");
    const clearBtn = document.getElementById("global-search-clear");
    const dropdown = document.getElementById("search-suggestions");

    if (!form || !input || !dropdown) return;

    let activeController = null;
    let requestSeq = 0;

    const closeDropdown = () => {
      dropdown.classList.remove("open");
    };

    const syncClearBtn = () => {
      if (!clearBtn) return;
      clearBtn.classList.toggle("visible", input.value.trim().length > 0);
    };

    const runSearch = debounce(async (rawQuery) => {
      const query = rawQuery.trim();
      if (query.length < 2) {
        if (activeController) activeController.abort();
        closeDropdown();
        return;
      }

      if (activeController) activeController.abort();
      activeController = new AbortController();
      const mySeq = ++requestSeq;

      dropdown.innerHTML = `<div class="suggestion-status">Searching for "${escapeHtml(query)}"...</div>`;
      dropdown.classList.add("open");

      try {
        const { products } = await Zepto.api.searchProducts(query, {
          signal: activeController.signal,
          limit: 6,
        });

        if (mySeq !== requestSeq) return;

        if (!products.length) {
          dropdown.innerHTML = `<div class="suggestion-status">No products found for "${escapeHtml(
            query
          )}"</div>`;
          return;
        }

        dropdown.innerHTML =
          products
            .map(
              (item) => `
            <button type="button" class="suggestion-item" data-id="${item.id}">
              <img class="suggestion-thumb" src="${escapeHtml(item.thumbnail)}" alt="" onerror="this.onerror=null;this.src='${
                Zepto.config.IMAGE_FALLBACK
              }';">
              <div class="suggestion-info">
                <div class="suggestion-title">${escapeHtml(item.title)}</div>
                <div class="suggestion-meta">${escapeHtml(item.category.replace(/-/g, " "))} · ★ ${
                item.rating
              }</div>
              </div>
              <span class="suggestion-price">${formatINR(item.price)}</span>
            </button>
          `
            )
            .join("") +
          `<a class="suggestion-footer" href="./products.html?q=${encodeURIComponent(
            query
          )}">See all results for "${escapeHtml(query)}" <i class="fa-solid fa-arrow-right"></i></a>`;
      } catch (err) {
        if (err.name === "AbortError" || mySeq !== requestSeq) return;
        dropdown.innerHTML = `<div class="suggestion-status">Could not load suggestions. Press Enter to search.</div>`;
      }
    }, 300);

    input.addEventListener("input", () => {
      syncClearBtn();
      runSearch(input.value);
    });

    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        input.value = "";
        syncClearBtn();
        closeDropdown();
        input.focus();
      });
    }

    dropdown.addEventListener("click", (e) => {
      const itemBtn = e.target.closest(".suggestion-item");
      if (!itemBtn) return;
      const id = Number(itemBtn.dataset.id);
      closeDropdown();
      openProductModal(id);
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const query = input.value.trim();
      closeDropdown();
      if (!query) return;
      window.location.assign(`./products.html?q=${encodeURIComponent(query)}`);
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest(".nav-search-wrap")) {
        closeDropdown();
      }
    });

    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeDropdown();
      }
    });

    const initialQ = getUrlParam("q");
    if (initialQ) {
      input.value = initialQ;
      syncClearBtn();
    }
  }

  Zepto.ui = {
    renderProductCard,
    refreshAllProductCards,
    renderSkeletonGrid,
    renderStateCard,
    bindProductGridEvents,
    openProductModal,
    closeProductModal,
    initGlobalSearch,
  };

  document.addEventListener("DOMContentLoaded", () => {
    initGlobalSearch();
  });
})(window);
