(function (window, document) {
  "use strict";

  const Zepto = (window.Zepto = window.Zepto || {});

  const MEASUREMENT_ID = "G-RZWRH3C1J5";
  const PRODUCTION_HOST = "zepto-clone-saikiran.vercel.app";
  const CONSENT_KEY = "zeptoAnalyticsConsent";
  const SAFE_SLUG_RE = /^[a-z0-9-]+$/i;

  let gaInitialized = false;
  let pageViewSent = false;
  let lastOpenedModalId = null;
  let viewCartSent = false;
  let beginCheckoutSent = false;
  const sentListSignatures = new Map();

  function getConsent() {
    try {
      const val = localStorage.getItem(CONSENT_KEY);
      return val === "granted" || val === "denied" ? val : null;
    } catch {
      return null;
    }
  }

  function setConsent(value) {
    try {
      localStorage.setItem(CONSENT_KEY, value);
    } catch {
      // Ignore storage errors
    }
  }

  function isAllowedHost() {
    return (
      window.location.hostname === PRODUCTION_HOST ||
      window.__ZEPTO_ENABLE_MOCK_ANALYTICS__ === true
    );
  }

  function sanitizeUrlString(rawUrl, allowCatParam = true) {
    try {
      const url = new URL(rawUrl, window.location.origin);
      let safeSearch = "";
      if (allowCatParam && url.pathname.endsWith("/category.html")) {
        const cat = url.searchParams.get("cat");
        if (cat && SAFE_SLUG_RE.test(cat)) {
          safeSearch = `?cat=${encodeURIComponent(cat.toLowerCase())}`;
        }
      }
      return `${url.origin}${url.pathname}${safeSearch}`;
    } catch {
      return `${window.location.origin}${window.location.pathname}`;
    }
  }

  function sanitizePagePath() {
    const path = window.location.pathname || "/";
    if (path.endsWith("/category.html")) {
      const cat = new URLSearchParams(window.location.search).get("cat");
      if (cat && SAFE_SLUG_RE.test(cat)) {
        return `${path}?cat=${encodeURIComponent(cat.toLowerCase())}`;
      }
    }
    return path;
  }

  function sanitizeReferrer(rawRef) {
    if (!rawRef) return "";
    try {
      const refUrl = new URL(rawRef);
      if (refUrl.protocol !== "http:" && refUrl.protocol !== "https:") return "";
      if (refUrl.origin === window.location.origin) {
        return sanitizeUrlString(refUrl.href, true);
      }
      return `${refUrl.origin}${refUrl.pathname}`;
    } catch {
      return "";
    }
  }

  function sanitizePageTitle() {
    const path = window.location.pathname || "/";
    if (path.endsWith("/products.html")) {
      return "Browse Products — Zepto Clone Frontend Project";
    }
    if (path.endsWith("/cart.html")) {
      return "Shopping Cart — Zepto Clone Frontend Project";
    }
    if (path.endsWith("/wishlist.html")) {
      return "Saved Wishlist — Zepto Clone Frontend Project";
    }
    if (path.endsWith("/checkout.html")) {
      return "Demo Checkout — Zepto Clone Frontend Project";
    }
    return String(document.title || "Zepto Clone").slice(0, 120);
  }

  function initGa4() {
    if (gaInitialized || getConsent() !== "granted" || !isAllowedHost()) {
      return false;
    }

    gaInitialized = true;
    window[`ga-disable-${MEASUREMENT_ID}`] = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag =
      window.gtag ||
      function () {
        window.dataLayer.push(arguments);
      };

    if (!document.getElementById("zepto-gtag-script")) {
      const script = document.createElement("script");
      script.id = "zepto-gtag-script";
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(
        MEASUREMENT_ID
      )}`;
      script.onerror = () => {
        // Fail silently if analytics script is blocked
      };
      document.head.appendChild(script);
    }

    window.gtag("js", new Date());
    window.gtag("config", MEASUREMENT_ID, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      restricted_data_processing: true,
      anonymize_ip: true,
    });

    if (!pageViewSent) {
      pageViewSent = true;
      window.gtag("event", "page_view", {
        page_location: sanitizeUrlString(window.location.href, true),
        page_path: sanitizePagePath(),
        page_title: sanitizePageTitle(),
        page_referrer: sanitizeReferrer(document.referrer),
      });
    }

    return true;
  }

  function sendEvent(eventName, params = {}) {
    if (getConsent() !== "granted" || !isAllowedHost()) return;
    if (!gaInitialized && !initGa4()) return;
    if (typeof window.gtag !== "function") return;
    window.gtag("event", eventName, params);
  }

  function toGaItem(product, quantity = 1) {
    const qty = Math.max(1, Math.floor(Number(quantity) || 1));
    const unitPrice = Math.max(0, Number(product.price || 0));
    return {
      item_id: String(product.id),
      item_name: String(product.title || "Product").slice(0, 100),
      item_category: String(product.category || "general").slice(0, 60),
      item_brand: String(product.brand || "Zepto Select").slice(0, 60),
      price: unitPrice,
      quantity: qty,
    };
  }

  /* ==========================================
     GA4 RECOMMENDED E-COMMERCE EVENTS
  ========================================== */
  function trackViewItemList(listId, listName, products) {
    if (!Array.isArray(products) || !products.length) return;
    const sliced = products.slice(0, 20);
    const sig = sliced.map((p) => p.id).join(",");
    if (sentListSignatures.get(listId) === sig) return;
    sentListSignatures.set(listId, sig);

    sendEvent("view_item_list", {
      item_list_id: String(listId),
      item_list_name: String(listName),
      items: sliced.map((p) => toGaItem(p, 1)),
    });
  }

  function trackSelectItem(product, listId = "catalog", listName = "Catalog") {
    if (!product || !product.id) return;
    sendEvent("select_item", {
      item_list_id: String(listId),
      item_list_name: String(listName),
      items: [toGaItem(product, 1)],
    });
  }

  function trackViewItem(product) {
    if (!product || !product.id) return;
    const id = Number(product.id);
    if (lastOpenedModalId === id) return;
    lastOpenedModalId = id;

    sendEvent("view_item", {
      currency: "INR",
      value: Number(product.price || 0),
      items: [toGaItem(product, 1)],
    });
  }

  function resetViewItemLock() {
    lastOpenedModalId = null;
  }

  function trackAddToCart(product, quantity = 1) {
    if (!product || !product.id) return;
    const qty = Math.max(1, Math.floor(Number(quantity) || 1));
    const value = Math.round(Number(product.price || 0) * qty);
    sendEvent("add_to_cart", {
      currency: "INR",
      value,
      items: [toGaItem(product, qty)],
    });
  }

  function trackRemoveFromCart(product, quantity = 1) {
    if (!product || !product.id) return;
    const qty = Math.max(1, Math.floor(Number(quantity) || 1));
    const value = Math.round(Number(product.price || 0) * qty);
    sendEvent("remove_from_cart", {
      currency: "INR",
      value,
      items: [toGaItem(product, qty)],
    });
  }

  function trackViewCart(items, value) {
    if (viewCartSent || !Array.isArray(items) || !items.length) return;
    viewCartSent = true;
    sendEvent("view_cart", {
      currency: "INR",
      value: Math.round(Number(value || 0)),
      items: items.slice(0, 20).map((item) => toGaItem(item, item.qty)),
    });
  }

  function trackAddToWishlist(product) {
    if (!product || !product.id) return;
    sendEvent("add_to_wishlist", {
      currency: "INR",
      value: Number(product.price || 0),
      items: [toGaItem(product, 1)],
    });
  }

  function trackBeginCheckout(items, value) {
    if (beginCheckoutSent || !Array.isArray(items) || !items.length) return;
    beginCheckoutSent = true;
    sendEvent("begin_checkout", {
      currency: "INR",
      value: Math.round(Number(value || 0)),
      items: items.slice(0, 20).map((item) => toGaItem(item, item.qty)),
    });
  }

  /* ==========================================
     CUSTOM EVENTS
  ========================================== */
  function trackRemoveFromWishlist(product) {
    if (!product || !product.id) return;
    sendEvent("remove_from_wishlist", {
      currency: "INR",
      value: Number(product.price || 0),
      items: [toGaItem(product, 1)],
    });
  }

  function trackCategorySelected(slug, name, source = "category_switcher") {
    if (!slug || !SAFE_SLUG_RE.test(slug)) return;
    sendEvent("category_selected", {
      category_slug: String(slug).toLowerCase(),
      category_name: String(name || slug).slice(0, 60),
      selection_source: String(source),
    });
  }

  function trackFilterApplied(filterType, filterValue, pageName = "catalog") {
    sendEvent("filter_applied", {
      filter_type: String(filterType).slice(0, 40),
      filter_value: String(filterValue).slice(0, 40),
      page_name: String(pageName).slice(0, 40),
    });
  }

  function trackSortApplied(sortBy, pageName = "catalog") {
    sendEvent("sort_applied", {
      sort_by: String(sortBy).slice(0, 40),
      page_name: String(pageName).slice(0, 40),
    });
  }

  function trackDemoOrderCompleted({ itemCount, value }) {
    sendEvent("demo_order_completed", {
      currency: "INR",
      demo_order_value: Math.round(Number(value || 0)),
      item_count: Math.max(1, Math.floor(Number(itemCount) || 1)),
      payment_method: "cash_on_delivery_demo",
      is_demo: true,
    });
  }

  /* ==========================================
     PRIVACY CONSENT BANNER UI
  ========================================== */
  function ensureConsentBanner() {
    let banner = document.getElementById("analytics-consent-banner");
    if (banner) return banner;

    banner = document.createElement("aside");
    banner.id = "analytics-consent-banner";
    banner.className = "consent-banner";
    banner.setAttribute("role", "dialog");
    banner.setAttribute("aria-label", "Analytics privacy preferences");
    banner.innerHTML = `
      <div class="consent-content">
        <p class="consent-title">Privacy &amp; Analytics Preferences</p>
        <p class="consent-desc">
          We use optional Google Analytics 4 cookies to measure page traffic and product interactions.
          No personal details, locations, or search queries are collected.
        </p>
        <p class="consent-status" id="consent-current-status"></p>
      </div>
      <div class="consent-actions">
        <button type="button" class="btn-secondary consent-btn" id="consent-reject-btn">Reject Analytics</button>
        <button type="button" class="btn-primary consent-btn" id="consent-accept-btn">Accept Analytics</button>
      </div>
    `;
    document.body.appendChild(banner);

    document.getElementById("consent-accept-btn").addEventListener("click", () => {
      setConsent("granted");
      hideConsentBanner();
      initGa4();
    });

    document.getElementById("consent-reject-btn").addEventListener("click", () => {
      setConsent("denied");
      window[`ga-disable-${MEASUREMENT_ID}`] = true;
      hideConsentBanner();
    });

    return banner;
  }

  function showConsentBanner() {
    const banner = ensureConsentBanner();
    const statusEl = document.getElementById("consent-current-status");
    const current = getConsent();
    if (statusEl) {
      statusEl.textContent =
        current === "granted"
          ? "Current setting: Analytics accepted"
          : current === "denied"
          ? "Current setting: Analytics rejected"
          : "";
      statusEl.style.display = current ? "block" : "none";
    }
    banner.classList.add("open");
  }

  function hideConsentBanner() {
    const banner = document.getElementById("analytics-consent-banner");
    if (banner) banner.classList.remove("open");
  }

  function initAnalyticsModule() {
    const consent = getConsent();

    if (consent === "granted") {
      initGa4();
    } else if (consent === "denied") {
      window[`ga-disable-${MEASUREMENT_ID}`] = true;
    } else {
      showConsentBanner();
    }

    const prefBtn = document.getElementById("analytics-preferences-btn");
    if (prefBtn) {
      prefBtn.addEventListener("click", showConsentBanner);
    }
  }

  Zepto.analytics = {
    MEASUREMENT_ID,
    getConsent,
    showConsentBanner,
    trackViewItemList,
    trackSelectItem,
    trackViewItem,
    resetViewItemLock,
    trackAddToCart,
    trackRemoveFromCart,
    trackViewCart,
    trackAddToWishlist,
    trackBeginCheckout,
    trackRemoveFromWishlist,
    trackCategorySelected,
    trackFilterApplied,
    trackSortApplied,
    trackDemoOrderCompleted,
  };

  document.addEventListener("DOMContentLoaded", initAnalyticsModule);
})(window, document);
