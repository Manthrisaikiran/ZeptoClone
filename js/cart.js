(function (window) {
  "use strict";

  const Zepto = (window.Zepto = window.Zepto || {});
  const {
    STORAGE_KEYS,
    FREE_DELIVERY_THRESHOLD,
    DELIVERY_FEE,
    PLATFORM_FEE,
    IMAGE_FALLBACK,
  } = Zepto.config;
  const {
    escapeHtml,
    sanitizeImageUrl,
    formatINR,
    safeStorageGet,
    safeStorageSet,
    showToast,
    confirmDialog,
  } = Zepto.utils;

  function normalizeStoredCartItem(raw) {
    if (!raw || typeof raw !== "object") return null;
    const id = Number(raw.id);
    const qty = Math.floor(Number(raw.qty));
    const price = Math.max(1, Math.round(Number(raw.price || 0)));
    const mrp = Math.max(price, Math.round(Number(raw.mrp || price)));
    const stock = Math.max(1, Math.floor(Number(raw.stock ?? 50)));
    if (!Number.isFinite(id) || id <= 0 || !Number.isFinite(qty) || qty <= 0) {
      return null;
    }
    return {
      id,
      title: String(raw.title || "Product"),
      brand: String(raw.brand || "Zepto Select"),
      category: String(raw.category || "general"),
      price,
      mrp,
      stock,
      qty: Math.min(qty, stock),
      thumbnail: sanitizeImageUrl(raw.thumbnail || raw.img),
    };
  }

  function getItems() {
    const rawList = safeStorageGet(STORAGE_KEYS.CART, []);
    if (!Array.isArray(rawList)) return [];
    const seen = new Map();
    rawList.forEach((entry) => {
      const item = normalizeStoredCartItem(entry);
      if (!item) return;
      if (seen.has(item.id)) {
        const existing = seen.get(item.id);
        existing.qty = Math.min(existing.stock, existing.qty + item.qty);
      } else {
        seen.set(item.id, item);
      }
    });
    return Array.from(seen.values());
  }

  function saveItems(items) {
    safeStorageSet(STORAGE_KEYS.CART, items);
    updateCartBadge();
  }

  function getTotalCount() {
    return getItems().reduce((sum, item) => sum + item.qty, 0);
  }

  function getItemQuantity(productId) {
    const id = Number(productId);
    const found = getItems().find((item) => item.id === id);
    return found ? found.qty : 0;
  }

  function addItem(product, qtyToAdd = 1) {
    if (!product || !product.id) {
      return { ok: false, reason: "Invalid product." };
    }
    const stock = Math.max(0, Math.floor(Number(product.stock ?? 50)));
    if (stock <= 0) {
      return { ok: false, reason: "This product is currently out of stock." };
    }

    const items = getItems();
    const existing = items.find((item) => item.id === Number(product.id));
    const addCount = Math.max(1, Math.floor(Number(qtyToAdd) || 1));

    if (existing) {
      existing.stock = stock;
      if (existing.qty >= stock) {
        return { ok: false, reason: `Only ${stock} units available in stock.` };
      }
      const nextQty = Math.min(stock, existing.qty + addCount);
      const addedActual = nextQty - existing.qty;
      existing.qty = nextQty;
      saveItems(items);
      if (addedActual > 0 && Zepto.analytics) {
        Zepto.analytics.trackAddToCart(existing, addedActual);
      }
      return { ok: addedActual > 0, qty: existing.qty };
    }

    const initialQty = Math.min(stock, addCount);
    const price = Math.max(1, Math.round(Number(product.price || 0)));
    const mrp = Math.max(price, Math.round(Number(product.mrp || price)));
    const newItem = {
      id: Number(product.id),
      title: String(product.title || "Product"),
      brand: String(product.brand || "Zepto Select"),
      category: String(product.category || "general"),
      price,
      mrp,
      stock,
      qty: initialQty,
      thumbnail: sanitizeImageUrl(product.thumbnail || product.img),
    };
    items.push(newItem);
    saveItems(items);
    if (Zepto.analytics) {
      Zepto.analytics.trackAddToCart(newItem, initialQty);
    }
    return { ok: true, qty: initialQty };
  }

  function increment(productId) {
    const id = Number(productId);
    const items = getItems();
    const item = items.find((entry) => entry.id === id);
    if (!item) return { ok: false, reason: "Item not found in cart." };
    if (item.qty >= item.stock) {
      return { ok: false, reason: `Maximum available stock (${item.stock}) reached.` };
    }
    item.qty++;
    saveItems(items);
    if (Zepto.analytics) {
      Zepto.analytics.trackAddToCart(item, 1);
    }
    return { ok: true, qty: item.qty };
  }

  function decrement(productId) {
    const id = Number(productId);
    let items = getItems();
    const item = items.find((entry) => entry.id === id);
    if (!item) return;
    const removedItem = { ...item };
    item.qty--;
    if (item.qty <= 0) {
      items = items.filter((entry) => entry.id !== id);
    }
    saveItems(items);
    if (Zepto.analytics) {
      Zepto.analytics.trackRemoveFromCart(removedItem, 1);
    }
  }

  function removeItem(productId) {
    const id = Number(productId);
    const existing = getItems();
    const removedItem = existing.find((entry) => entry.id === id);
    const items = existing.filter((entry) => entry.id !== id);
    saveItems(items);
    if (removedItem && Zepto.analytics) {
      Zepto.analytics.trackRemoveFromCart(removedItem, removedItem.qty);
    }
  }

  function clearCart(options = {}) {
    const existing = !options.silent ? getItems() : [];
    try {
      localStorage.removeItem(STORAGE_KEYS.CART);
    } catch {
      saveItems([]);
    }
    updateCartBadge();
    if (!options.silent && existing.length && Zepto.analytics) {
      existing.forEach((item) => Zepto.analytics.trackRemoveFromCart(item, item.qty));
    }
  }

  function calculateBill(items = getItems()) {
    if (!items.length) {
      return {
        itemCount: 0,
        uniqueCount: 0,
        mrpTotal: 0,
        sellingTotal: 0,
        productDiscount: 0,
        deliveryCharges: 0,
        platformFee: 0,
        grandTotal: 0,
        amountForFreeDelivery: FREE_DELIVERY_THRESHOLD,
      };
    }

    let mrpTotal = 0;
    let sellingTotal = 0;
    let itemCount = 0;

    items.forEach((item) => {
      mrpTotal += item.mrp * item.qty;
      sellingTotal += item.price * item.qty;
      itemCount += item.qty;
    });

    const productDiscount = Math.max(0, mrpTotal - sellingTotal);
    const deliveryCharges = sellingTotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE;
    const platformFee = PLATFORM_FEE;
    const grandTotal = sellingTotal + deliveryCharges + platformFee;
    const amountForFreeDelivery = Math.max(0, FREE_DELIVERY_THRESHOLD - sellingTotal);

    return {
      itemCount,
      uniqueCount: items.length,
      mrpTotal,
      sellingTotal,
      productDiscount,
      deliveryCharges,
      platformFee,
      grandTotal,
      amountForFreeDelivery,
    };
  }

  function updateCartBadge() {
    const count = getTotalCount();
    const badge = document.getElementById("cart-count");
    if (!badge) return;
    badge.textContent = String(count);
    badge.classList.toggle("empty", count === 0);
  }

  /* ==========================================
     CART PAGE RENDERER (cart.html)
  ========================================== */
  function renderCartPage() {
    const root = document.getElementById("cart-page-root");
    if (!root) return;

    const items = getItems();
    const clearBtn = document.getElementById("clear-cart-btn");
    if (clearBtn) {
      clearBtn.style.display = items.length ? "inline-flex" : "none";
    }

    if (!items.length) {
      root.innerHTML = "";
      Zepto.ui.renderStateCard(root, {
        icon: "fa-cart-shopping",
        title: "Your cart is empty",
        message: "Looks like you haven't added anything yet. Browse fresh groceries, snacks, and essentials delivered in 10 minutes.",
        actionText: "Browse Products",
        actionHref: "./products.html",
      });
      return;
    }

    const bill = calculateBill(items);
    if (Zepto.analytics) {
      Zepto.analytics.trackViewCart(items, bill.sellingTotal);
    }
    const itemsHtml = items
      .map((item) => {
        const lineTotal = item.price * item.qty;
        const lineMrp = item.mrp * item.qty;
        return `
          <article class="cart-item" data-id="${item.id}">
            <a href="#product-${item.id}" class="cart-item-img" data-cart-action="details" data-id="${item.id}" aria-label="View ${escapeHtml(item.title)}">
              <img src="${escapeHtml(item.thumbnail)}" alt="${escapeHtml(item.title)}" loading="lazy" onerror="this.onerror=null;this.src='${IMAGE_FALLBACK}';">
            </a>
            <div class="cart-item-info">
              <h3 class="cart-item-title">${escapeHtml(item.title)}</h3>
              <p class="cart-item-unit">${formatINR(item.price)} per unit · Stock: ${item.stock}</p>
              <div class="cart-item-prices">
                <span class="cart-item-total">${formatINR(lineTotal)}</span>
                ${lineMrp > lineTotal ? `<span class="cart-item-mrp">${formatINR(lineMrp)}</span>` : ""}
              </div>
            </div>
            <div class="cart-item-actions">
              <div class="qty-stepper" aria-label="Quantity selector for ${escapeHtml(item.title)}">
                <button type="button" class="qty-btn" data-cart-action="dec" data-id="${item.id}" aria-label="Decrease quantity">−</button>
                <span class="qty-val">${item.qty}</span>
                <button type="button" class="qty-btn" data-cart-action="inc" data-id="${item.id}" ${
          item.qty >= item.stock ? "disabled" : ""
        } aria-label="Increase quantity">+</button>
              </div>
              <button type="button" class="cart-remove-btn" data-cart-action="remove" data-id="${item.id}">
                <i class="fa-regular fa-trash-can" aria-hidden="true"></i> Remove
              </button>
            </div>
          </article>
        `;
      })
      .join("");

    const deliveryBanner =
      bill.deliveryCharges === 0
        ? `<div class="free-delivery-banner"><i class="fa-solid fa-circle-check" aria-hidden="true"></i> Yay! You unlocked FREE delivery on this order.</div>`
        : `<div class="free-delivery-banner pending"><i class="fa-solid fa-truck-fast" aria-hidden="true"></i> Add ${formatINR(
            bill.amountForFreeDelivery
          )} more for FREE delivery!</div>`;

    root.innerHTML = `
      <div class="cart-layout">
        <section class="cart-items-card" aria-label="Cart items">
          <div class="cart-items-list">${itemsHtml}</div>
        </section>
        <aside class="bill-card" aria-label="Bill summary">
          <h2>Bill Details</h2>
          ${deliveryBanner}
          <div class="bill-rows">
            <div class="bill-row">
              <span>Item Subtotal (${bill.itemCount} ${bill.itemCount === 1 ? "item" : "items"})</span>
              <span>${formatINR(bill.mrpTotal)}</span>
            </div>
            <div class="bill-row savings">
              <span>Product Discount</span>
              <span>−${formatINR(bill.productDiscount)}</span>
            </div>
            <div class="bill-row">
              <span>Delivery Charges</span>
              <span>${bill.deliveryCharges === 0 ? "FREE" : formatINR(bill.deliveryCharges)}</span>
            </div>
            <div class="bill-row">
              <span>Platform Fee</span>
              <span>${formatINR(bill.platformFee)}</span>
            </div>
            <div class="bill-row total">
              <span>Grand Total</span>
              <span>${formatINR(bill.grandTotal)}</span>
            </div>
          </div>
          <div class="bill-actions">
            <a href="./checkout.html" class="btn-green">
              Proceed to Checkout <i class="fa-solid fa-arrow-right" aria-hidden="true"></i>
            </a>
            <a href="./products.html" class="btn-secondary">
              <i class="fa-solid fa-bag-shopping" aria-hidden="true"></i> Continue Shopping
            </a>
          </div>
        </aside>
      </div>
    `;
  }

  function initCartPage() {
    const root = document.getElementById("cart-page-root");
    if (!root) return;

    renderCartPage();

    root.addEventListener("click", (e) => {
      const actionEl = e.target.closest("[data-cart-action]");
      if (!actionEl) return;

      const action = actionEl.dataset.cartAction;
      const id = Number(actionEl.dataset.id);

      if (action === "details") {
        e.preventDefault();
        Zepto.ui.openProductModal(id);
      } else if (action === "inc") {
        const res = increment(id);
        if (!res.ok) showToast(res.reason || "Stock limit reached", "error");
        renderCartPage();
      } else if (action === "dec") {
        decrement(id);
        renderCartPage();
      } else if (action === "remove") {
        removeItem(id);
        showToast("Item removed from cart", "info");
        renderCartPage();
      }
    });

    const clearBtn = document.getElementById("clear-cart-btn");
    if (clearBtn) {
      clearBtn.addEventListener("click", async () => {
        const confirmed = await confirmDialog({
          title: "Clear Shopping Cart?",
          message: "All items in your cart will be removed. Your wishlist and saved location will stay intact.",
          confirmText: "Clear Cart",
          cancelText: "Keep Items",
        });
        if (confirmed) {
          clearCart();
          showToast("Cart cleared", "info");
          renderCartPage();
        }
      });
    }
  }

  Zepto.cart = {
    getItems,
    saveItems,
    getTotalCount,
    getItemQuantity,
    addItem,
    increment,
    decrement,
    removeItem,
    clearCart,
    calculateBill,
    updateCartBadge,
    renderCartPage,
  };

  document.addEventListener("DOMContentLoaded", () => {
    updateCartBadge();
    initCartPage();
  });
})(window);
