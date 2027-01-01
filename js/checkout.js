(function (window) {
  "use strict";

  const Zepto = (window.Zepto = window.Zepto || {});
  const { IMAGE_FALLBACK } = Zepto.config;
  const { escapeHtml, formatINR, showToast } = Zepto.utils;

  function renderCheckout() {
    const root = document.getElementById("checkout-page-root");
    if (!root) return;

    const items = Zepto.cart ? Zepto.cart.getItems() : [];
    if (!items.length) {
      Zepto.ui.renderStateCard(root, {
        icon: "fa-bag-shopping",
        title: "Your cart is empty",
        message: "Add items to your cart before proceeding to demo checkout.",
        actionText: "Browse Products",
        actionHref: "./products.html",
      });
      return;
    }

    const bill = Zepto.cart.calculateBill(items);
    if (Zepto.analytics) {
      Zepto.analytics.trackBeginCheckout(items, bill.sellingTotal);
    }
    const savedLoc = Zepto.location ? Zepto.location.getSavedLocation() : null;
    const prefillPin = savedLoc && /^[1-9]\d{5}$/.test(savedLoc.pincode) ? savedLoc.pincode : "";
    const addressHint = savedLoc ? `Near ${savedLoc.label}` : "";

    root.innerHTML = `
      <div class="checkout-layout">
        <section class="checkout-card" aria-label="Delivery details form">
          <h2>Delivery Details (Demo)</h2>
          <form class="checkout-form" id="checkout-form" novalidate>
            <div class="form-row-2">
              <div class="form-field">
                <label for="cust-name">Full Name *</label>
                <input type="text" id="cust-name" name="name" placeholder="e.g., Sai Kiran" autocomplete="name" required>
                <span class="field-error" id="err-name"></span>
              </div>
              <div class="form-field">
                <label for="cust-mobile">Mobile Number *</label>
                <input type="tel" id="cust-mobile" name="mobile" placeholder="10-digit mobile number" maxlength="10" inputmode="numeric" autocomplete="tel" required>
                <span class="field-error" id="err-mobile"></span>
              </div>
            </div>
            <div class="form-field">
              <label for="cust-address">Delivery Address *</label>
              <textarea id="cust-address" name="address" rows="3" placeholder="Flat / House No., Street, Landmark" required>${escapeHtml(
                addressHint
              )}</textarea>
              <span class="field-error" id="err-address"></span>
            </div>
            <div class="form-row-2">
              <div class="form-field">
                <label for="cust-pincode">PIN Code *</label>
                <input type="text" id="cust-pincode" name="pincode" value="${escapeHtml(
                  prefillPin
                )}" placeholder="6-digit PIN code" maxlength="6" inputmode="numeric" required>
                <span class="field-error" id="err-pincode"></span>
              </div>
              <div class="form-field">
                <label for="cust-instructions">Delivery Note (Optional)</label>
                <input type="text" id="cust-instructions" name="note" placeholder="e.g., Leave at door">
                <span class="field-error"></span>
              </div>
            </div>
            <div class="payment-box">
              <label class="payment-option" for="pay-cod">
                <input type="radio" id="pay-cod" name="paymentMethod" value="cod" checked>
                <div>
                  <strong>Cash on Delivery (Demo)</strong>
                  <span>No real payment or card details are collected</span>
                </div>
              </label>
              <span class="demo-tag">DEMO MODE</span>
            </div>
            <button type="submit" class="btn-green place-order-btn">
              <i class="fa-solid fa-bolt" aria-hidden="true"></i>
              Place Demo Order · ${formatINR(bill.grandTotal)}
            </button>
          </form>
        </section>

        <aside class="checkout-card" aria-label="Order summary">
          <h2>Order Summary (${bill.itemCount} ${bill.itemCount === 1 ? "item" : "items"})</h2>
          <div class="summary-items">
            ${items
              .map(
                (item) => `
              <div class="summary-item">
                <div class="summary-item-left">
                  <img src="${escapeHtml(item.thumbnail)}" alt="" onerror="this.onerror=null;this.src='${IMAGE_FALLBACK}';">
                  <div style="min-width:0;">
                    <div class="summary-item-name">${escapeHtml(item.title)}</div>
                    <div class="summary-item-qty">Qty: ${item.qty} × ${formatINR(item.price)}</div>
                  </div>
                </div>
                <span class="summary-item-price">${formatINR(item.price * item.qty)}</span>
              </div>
            `
              )
              .join("")}
          </div>
          <div class="bill-rows">
            <div class="bill-row">
              <span>Item Subtotal (MRP)</span>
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
              <span>Grand Total (COD Demo)</span>
              <span>${formatINR(bill.grandTotal)}</span>
            </div>
          </div>
        </aside>
      </div>
    `;

    bindFormHandlers(bill);
  }

  function setFieldError(inputId, errorId, message) {
    const input = document.getElementById(inputId);
    const errEl = document.getElementById(errorId);
    if (input) input.classList.toggle("invalid", Boolean(message));
    if (errEl) errEl.textContent = message || "";
  }

  function bindFormHandlers(bill) {
    const form = document.getElementById("checkout-form");
    if (!form) return;

    const nameInput = document.getElementById("cust-name");
    const mobileInput = document.getElementById("cust-mobile");
    const addressInput = document.getElementById("cust-address");
    const pinInput = document.getElementById("cust-pincode");

    [
      [nameInput, "err-name"],
      [mobileInput, "err-mobile"],
      [addressInput, "err-address"],
      [pinInput, "err-pincode"],
    ].forEach(([el, errId]) => {
      if (!el) return;
      el.addEventListener("input", () => setFieldError(el.id, errId, ""));
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();

      const name = nameInput.value.trim();
      const mobile = mobileInput.value.trim();
      const address = addressInput.value.trim();
      const pincode = pinInput.value.trim();

      let valid = true;

      if (name.length < 2) {
        setFieldError("cust-name", "err-name", "Please enter your full name (at least 2 characters).");
        valid = false;
      }

      if (!/^[6-9]\d{9}$/.test(mobile)) {
        setFieldError(
          "cust-mobile",
          "err-mobile",
          "Enter a valid 10-digit Indian mobile number starting with 6-9."
        );
        valid = false;
      }

      if (address.length < 10) {
        setFieldError(
          "cust-address",
          "err-address",
          "Please enter a complete delivery address (at least 10 characters)."
        );
        valid = false;
      }

      if (!/^[1-9]\d{5}$/.test(pincode)) {
        setFieldError("cust-pincode", "err-pincode", "Enter a valid 6-digit Indian PIN code.");
        valid = false;
      }

      if (!valid) {
        showToast("Please fix the highlighted checkout fields", "error");
        return;
      }

      // Generate demo order confirmation without persisting sensitive customer details
      const orderId = `#ZEP-${Math.floor(100000 + Math.random() * 900000)}`;
      const etaMinutes = Math.floor(6 + Math.random() * 5);

      // Clear ONLY cartItems; preserve wishlistItems and userLocation
      Zepto.cart.clearCart({ silent: true });
      if (Zepto.analytics) {
        Zepto.analytics.trackDemoOrderCompleted({
          itemCount: bill.itemCount,
          value: bill.grandTotal,
        });
      }
      showToast("Demo order placed successfully!", "success");

      renderOrderSuccess({
        orderId,
        etaMinutes,
        customerName: name,
        pincode,
        itemCount: bill.itemCount,
        grandTotal: bill.grandTotal,
      });
    });
  }

  function renderOrderSuccess(order) {
    const root = document.getElementById("checkout-page-root");
    if (!root) return;

    root.innerHTML = `
      <section class="order-success-card" aria-live="polite">
        <div class="success-badge">
          <i class="fa-solid fa-check" aria-hidden="true"></i>
        </div>
        <span class="demo-tag">DEMO ORDER CONFIRMATION</span>
        <h1>Order Placed Successfully!</h1>
        <p style="color:var(--text-secondary);max-width:460px;">
          Thank you, <strong>${escapeHtml(order.customerName)}</strong>! Your simulated quick-commerce order is confirmed and no real charge was made.
        </p>
        <div class="order-meta-grid">
          <div class="order-meta-item">
            <span>Demo Order ID</span>
            <strong>${escapeHtml(order.orderId)}</strong>
          </div>
          <div class="order-meta-item">
            <span>Estimated Delivery</span>
            <strong>⚡ ${order.etaMinutes} minutes</strong>
          </div>
          <div class="order-meta-item">
            <span>Items &amp; Payment</span>
            <strong>${order.itemCount} items · Cash on Delivery</strong>
          </div>
          <div class="order-meta-item">
            <span>Amount Payable (PIN ${escapeHtml(order.pincode)})</span>
            <strong>${formatINR(order.grandTotal)}</strong>
          </div>
        </div>
        <p style="font-size:0.78rem;color:var(--text-muted);">
          Your cart has been cleared. Your wishlist and saved delivery locality remain preserved.
        </p>
        <div class="success-actions">
          <a href="./index.html" class="btn-primary">
            <i class="fa-solid fa-house" aria-hidden="true"></i> Back to Home
          </a>
          <a href="./products.html" class="btn-secondary">
            <i class="fa-solid fa-bag-shopping" aria-hidden="true"></i> Continue Shopping
          </a>
        </div>
      </section>
    `;
  }

  document.addEventListener("DOMContentLoaded", renderCheckout);
})(window);
