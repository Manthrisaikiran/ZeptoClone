(function (window, document) {
  "use strict";

  const Zepto = (window.Zepto = window.Zepto || {});

  const MEASUREMENT_ID = "G-RZWRH3C1J5";
  const CLARITY_PROJECT_ID = "10231a5cd23";
  const PRODUCTION_HOST = "zepto-clone-saikiran.vercel.app";
  const LEGACY_CONSENT_KEY = "zeptoAnalyticsConsent";
  const CONSENT_PREFS_KEY = "zeptoConsentPrefs";
  const SAFE_SLUG_RE = /^[a-z0-9-]+$/i;

  let gaInitialized = false;
  let clarityInitialized = false;
  let pageViewSent = false;
  let lastOpenedModalId = null;
  let viewCartSent = false;
  let beginCheckoutSent = false;
  const sentListSignatures = new Map();

  function getConsentPrefs() {
    try {
      const raw = localStorage.getItem(CONSENT_PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          const ga4 = parsed.ga4 === "granted" ? "granted" : "denied";
          const clarity = parsed.clarity === "granted" ? "granted" : "denied";
          return { ga4, clarity, hasExplicitChoice: true };
        }
      }
      const legacy = localStorage.getItem(LEGACY_CONSENT_KEY);
      if (legacy === "granted") {
        // Existing GA4 consent never auto-enables Clarity session recording
        return { ga4: "granted", clarity: "denied", hasExplicitChoice: true };
      }
      if (legacy === "denied") {
        return { ga4: "denied", clarity: "denied", hasExplicitChoice: true };
      }
    } catch {
      // Ignore corrupted storage
    }
    return { ga4: null, clarity: "denied", hasExplicitChoice: false };
  }

  function saveConsentPrefs({ ga4, clarity }) {
    const clean = {
      ga4: ga4 === "granted" ? "granted" : "denied",
      clarity: clarity === "granted" ? "granted" : "denied",
    };
    try {
      localStorage.setItem(CONSENT_PREFS_KEY, JSON.stringify(clean));
      localStorage.setItem(LEGACY_CONSENT_KEY, clean.ga4);
    } catch {
      // Ignore storage errors
    }
    return clean;
  }

  function getConsent() {
    return getConsentPrefs().ga4;
  }

  function getClarityConsent() {
    const prefs = getConsentPrefs();
    return prefs.hasExplicitChoice ? prefs.clarity : null;
  }

  function isAllowedHost() {
    return (
      window.location.hostname === PRODUCTION_HOST ||
      window.__ZEPTO_ENABLE_MOCK_ANALYTICS__ === true
    );
  }

  function isClarityEligiblePage() {
    const path = (window.location.pathname || "/").toLowerCase();
    if (path.includes("checkout")) return false;

    const allowedPaths = [
      "/",
      "/index.html",
      "/products.html",
      "/category.html",
      "/wishlist.html",
      "/cart.html",
    ];
    if (!allowedPaths.some((p) => path === p || path.endsWith(p))) {
      return false;
    }

    if (window.location.search) {
      const params = new URLSearchParams(window.location.search);
      const keys = Array.from(params.keys());
      if (path.endsWith("/category.html") && keys.length === 1 && keys[0] === "cat") {
        const cat = params.get("cat") || "";
        return SAFE_SLUG_RE.test(cat);
      }
      // Skip Clarity whenever raw user-entered query parameters (e.g. ?q=) are present
      return false;
    }

    return true;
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
      script.onerror = () => {};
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

  function initClarity() {
    if (
      clarityInitialized ||
      getClarityConsent() !== "granted" ||
      !isAllowedHost() ||
      !isClarityEligiblePage()
    ) {
      return false;
    }

    clarityInitialized = true;

    (function (c, l, a, r, i, t, y) {
      c[a] =
        c[a] ||
        function () {
          (c[a].q = c[a].q || []).push(arguments);
        };
      t = l.createElement(r);
      t.async = 1;
      t.src = "https://www.clarity.ms/tag/" + i;
      t.onerror = function () {};
      y = l.getElementsByTagName(r)[0];
      y.parentNode.insertBefore(t, y);
    })(window, document, "clarity", "script", CLARITY_PROJECT_ID);

    window.clarity("consentv2", {
      ad_Storage: "denied",
      analytics_Storage: "granted",
    });

    return true;
  }

  function withdrawClarityConsent() {
    if (typeof window.clarity === "function") {
      window.clarity("consentv2", {
        ad_Storage: "denied",
        analytics_Storage: "denied",
      });
    }
    if (clarityInitialized) {
      clarityInitialized = false;
      window.location.reload();
    }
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
     UNIFIED PRIVACY & CONSENT BANNER UI
  ========================================== */
  function applyConsentDecision(nextGa4, nextClarity) {
    const wasClarityActive = clarityInitialized;
    const saved = saveConsentPrefs({ ga4: nextGa4, clarity: nextClarity });
    hideConsentBanner();

    if (saved.ga4 === "granted") {
      initGa4();
    } else {
      window[`ga-disable-${MEASUREMENT_ID}`] = true;
    }

    if (saved.clarity === "granted") {
      initClarity();
    } else if (wasClarityActive || typeof window.clarity === "function") {
      withdrawClarityConsent();
    }
  }

  function ensureConsentBanner() {
    let banner = document.getElementById("analytics-consent-banner");
    if (banner) return banner;

    banner = document.createElement("aside");
    banner.id = "analytics-consent-banner";
    banner.className = "consent-banner";
    banner.setAttribute("role", "dialog");
    banner.setAttribute("aria-label", "Analytics and recording privacy preferences");
    banner.innerHTML = `
      <div class="consent-content">
        <p class="consent-title">Privacy &amp; Analytics Preferences</p>
        <p class="consent-desc">
          Choose which optional analytics tools may run. <strong>Google Analytics 4</strong> measures page visits and
          shopping events. <strong>Microsoft Clarity</strong> records anonymous click/scroll heatmaps and masked
          sessions (disabled on checkout). No personal details or search terms are collected.
        </p>
        <p class="consent-status" id="consent-current-status"></p>
      </div>
      <div class="consent-prefs-panel" id="consent-prefs-panel">
        <label class="consent-toggle-row" for="consent-ga4-toggle">
          <div>
            <strong>Google Analytics 4 (Visitor Measurement)</strong>
            <span>Measures page views, categories, cart, and wishlist interactions.</span>
          </div>
          <input type="checkbox" id="consent-ga4-toggle">
        </label>
        <label class="consent-toggle-row" for="consent-clarity-toggle">
          <div>
            <strong>Microsoft Clarity (Session Recordings &amp; Heatmaps)</strong>
            <span>Off by default. Captures masked interaction replays (never on checkout).</span>
          </div>
          <input type="checkbox" id="consent-clarity-toggle">
        </label>
        <div class="consent-actions">
          <button type="button" class="btn-green consent-btn" id="consent-save-btn">Save Preferences</button>
        </div>
      </div>
      <div class="consent-actions">
        <button type="button" class="consent-link-btn" id="consent-manage-btn" aria-expanded="false" aria-controls="consent-prefs-panel">
          Manage Preferences
        </button>
        <button type="button" class="btn-secondary consent-btn" id="consent-reject-btn">Reject All</button>
        <button type="button" class="btn-primary consent-btn" id="consent-accept-btn">Accept All</button>
      </div>
    `;
    document.body.appendChild(banner);

    const prefsPanel = document.getElementById("consent-prefs-panel");
    const manageBtn = document.getElementById("consent-manage-btn");
    const ga4Toggle = document.getElementById("consent-ga4-toggle");
    const clarityToggle = document.getElementById("consent-clarity-toggle");

    manageBtn.addEventListener("click", () => {
      const opening = !prefsPanel.classList.contains("open");
      prefsPanel.classList.toggle("open", opening);
      manageBtn.setAttribute("aria-expanded", opening ? "true" : "false");
    });

    document.getElementById("consent-accept-btn").addEventListener("click", () => {
      applyConsentDecision("granted", "granted");
    });

    document.getElementById("consent-reject-btn").addEventListener("click", () => {
      applyConsentDecision("denied", "denied");
    });

    document.getElementById("consent-save-btn").addEventListener("click", () => {
      applyConsentDecision(
        ga4Toggle.checked ? "granted" : "denied",
        clarityToggle.checked ? "granted" : "denied"
      );
    });

    return banner;
  }

  function showConsentBanner(expandPreferences = false) {
    const banner = ensureConsentBanner();
    const prefs = getConsentPrefs();
    const statusEl = document.getElementById("consent-current-status");
    const ga4Toggle = document.getElementById("consent-ga4-toggle");
    const clarityToggle = document.getElementById("consent-clarity-toggle");
    const prefsPanel = document.getElementById("consent-prefs-panel");
    const manageBtn = document.getElementById("consent-manage-btn");

    if (ga4Toggle) ga4Toggle.checked = prefs.ga4 === "granted";
    // Clarity defaults strictly to OFF unless explicitly granted
    if (clarityToggle) clarityToggle.checked = prefs.clarity === "granted";

    if (statusEl) {
      if (prefs.hasExplicitChoice) {
        statusEl.textContent = `Current settings — GA4: ${
          prefs.ga4 === "granted" ? "Accepted" : "Rejected"
        } · Clarity Recordings: ${prefs.clarity === "granted" ? "Accepted" : "Rejected"}`;
        statusEl.style.display = "block";
      } else {
        statusEl.textContent = "";
        statusEl.style.display = "none";
      }
    }

    if (prefsPanel && manageBtn) {
      prefsPanel.classList.toggle("open", Boolean(expandPreferences));
      manageBtn.setAttribute("aria-expanded", expandPreferences ? "true" : "false");
    }

    banner.classList.add("open");
  }

  function hideConsentBanner() {
    const banner = document.getElementById("analytics-consent-banner");
    if (banner) banner.classList.remove("open");
  }

  function initAnalyticsModule() {
    const prefs = getConsentPrefs();

    if (prefs.ga4 === "granted") {
      initGa4();
    } else if (prefs.ga4 === "denied") {
      window[`ga-disable-${MEASUREMENT_ID}`] = true;
    }

    if (prefs.clarity === "granted") {
      initClarity();
    }

    if (!prefs.hasExplicitChoice) {
      showConsentBanner(false);
    }

    const prefBtn = document.getElementById("analytics-preferences-btn");
    if (prefBtn) {
      prefBtn.addEventListener("click", () => showConsentBanner(true));
    }
  }

  Zepto.analytics = {
    MEASUREMENT_ID,
    CLARITY_PROJECT_ID,
    getConsent,
    getClarityConsent,
    isClarityActive: () => clarityInitialized,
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
