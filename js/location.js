(function (window) {
  "use strict";

  const Zepto = (window.Zepto = window.Zepto || {});
  const { STORAGE_KEYS } = Zepto.config;
  const { escapeHtml, showToast } = Zepto.utils;

  const PRESET_LOCATIONS = [
    { label: "Indiranagar, Bengaluru", pincode: "560038" },
    { label: "Madhapur, Hyderabad", pincode: "500081" },
    { label: "Bandra West, Mumbai", pincode: "400050" },
    { label: "Connaught Place, New Delhi", pincode: "110001" },
    { label: "Koregaon Park, Pune", pincode: "411001" },
  ];

  function getSavedLocation() {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.LOCATION);
      if (!raw) return null;
      if (raw.startsWith("{")) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.label === "string" && parsed.label.trim()) {
          return {
            label: parsed.label.trim(),
            pincode: String(parsed.pincode || "").trim(),
          };
        }
        return null;
      }
      // Backward compatibility for plain-text stored locations
      const cleaned = raw.replace(/<[^>]*>/g, "").trim();
      return cleaned ? { label: cleaned, pincode: "" } : null;
    } catch {
      return null;
    }
  }

  function saveLocation(loc) {
    const clean = {
      label: String(loc.label || "").trim(),
      pincode: String(loc.pincode || "").trim(),
    };
    try {
      localStorage.setItem(STORAGE_KEYS.LOCATION, JSON.stringify(clean));
    } catch {
      // Ignore storage quota errors
    }
    renderSavedLocation();
    return clean;
  }

  function renderSavedLocation() {
    const saved = getSavedLocation();
    const textEl = document.getElementById("location-text");
    const displayLabel = saved
      ? saved.pincode
        ? `${saved.label} (${saved.pincode})`
        : saved.label
      : "Select Address";

    if (textEl) {
      textEl.textContent = displayLabel;
    }

    const cartLocationEl = document.getElementById("cart-delivery-location");
    if (cartLocationEl) {
      cartLocationEl.textContent = saved ? displayLabel : "your selected address";
    }
  }

  function ensureLocationModal() {
    let backdrop = document.getElementById("location-modal");
    if (backdrop) return backdrop;

    backdrop = document.createElement("div");
    backdrop.id = "location-modal";
    backdrop.className = "modal-backdrop";
    backdrop.setAttribute("data-clarity-mask", "true");
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-labelledby", "loc-modal-title");
    backdrop.innerHTML = `
      <div class="modal-dialog modal-sm">
        <button type="button" class="modal-close" id="loc-close-btn" aria-label="Close location picker">
          <i class="fa-solid fa-xmark"></i>
        </button>
        <div class="loc-header">
          <h2 id="loc-modal-title">Select Delivery Location</h2>
          <p>Choose your delivery area to check 10-minute availability.</p>
        </div>
        <button type="button" class="btn-primary loc-detect-btn" id="loc-detect-btn">
          <i class="fa-solid fa-location-crosshairs" aria-hidden="true"></i>
          Detect My Current Location
        </button>
        <div class="loc-status" id="loc-status" role="status"></div>
        <div class="loc-divider">Or enter delivery locality manually</div>
        <form class="loc-form" id="loc-manual-form" novalidate>
          <div class="loc-field">
            <label for="loc-area-input">Locality / Area / City</label>
            <input type="text" id="loc-area-input" placeholder="e.g., Madhapur, Hyderabad" maxlength="80" required>
          </div>
          <div class="loc-field">
            <label for="loc-pin-input">PIN Code (Optional)</label>
            <input type="text" id="loc-pin-input" placeholder="e.g., 500081" maxlength="6" inputmode="numeric">
          </div>
          <button type="submit" class="btn-green">Save Delivery Location</button>
        </form>
        <div class="loc-presets" aria-label="Popular localities">
          ${PRESET_LOCATIONS.map(
            (p) =>
              `<button type="button" class="loc-chip" data-label="${escapeHtml(
                p.label
              )}" data-pin="${escapeHtml(p.pincode)}">${escapeHtml(p.label)}</button>`
          ).join("")}
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const closeBtn = document.getElementById("loc-close-btn");
    const detectBtn = document.getElementById("loc-detect-btn");
    const statusBox = document.getElementById("loc-status");
    const manualForm = document.getElementById("loc-manual-form");
    const areaInput = document.getElementById("loc-area-input");
    const pinInput = document.getElementById("loc-pin-input");

    const setStatus = (msg, type) => {
      statusBox.textContent = msg;
      statusBox.className = `loc-status show ${type}`;
    };

    const closeModal = () => {
      backdrop.classList.remove("open");
    };

    closeBtn.addEventListener("click", closeModal);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && backdrop.classList.contains("open")) {
        closeModal();
      }
    });

    detectBtn.addEventListener("click", () => {
      if (!navigator.geolocation) {
        setStatus("Geolocation is not supported by your browser. Please enter your area manually.", "error");
        return;
      }

      detectBtn.disabled = true;
      setStatus("Requesting location permission...", "info");

      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const { latitude, longitude } = position.coords;
          setStatus("Fetching area details...", "info");

          try {
            const response = await fetch(
              `https://nominatim.openstreetmap.org/reverse?lat=${encodeURIComponent(
                latitude
              )}&lon=${encodeURIComponent(longitude)}&format=jsonv2`,
              { headers: { Accept: "application/json" } }
            );
            if (!response.ok) {
              throw new Error(`Reverse geocode failed (${response.status})`);
            }
            const data = await response.json();
            const addr = data.address || {};
            const locality =
              addr.suburb ||
              addr.neighbourhood ||
              addr.village ||
              addr.town ||
              addr.city_district ||
              "";
            const city = addr.city || addr.town || addr.state_district || addr.state || "";
            const pincode = addr.postcode || "";
            const label = [locality, city].filter(Boolean).join(", ") || "Current Location";

            saveLocation({ label, pincode });
            setStatus(`Location set to ${label}${pincode ? ` (${pincode})` : ""}`, "success");
            showToast(`Delivery location updated to ${label}`, "success");
            setTimeout(closeModal, 550);
          } catch {
            setStatus(
              "Could not resolve street address from coordinates. Please enter your locality manually below.",
              "error"
            );
          } finally {
            detectBtn.disabled = false;
          }
        },
        (error) => {
          detectBtn.disabled = false;
          if (error.code === error.PERMISSION_DENIED) {
            setStatus(
              "Location permission was denied. You can choose a locality below or type it manually.",
              "error"
            );
          } else if (error.code === error.TIMEOUT) {
            setStatus("Location request timed out. Please try again or enter manually.", "error");
          } else {
            setStatus("Unable to detect your location. Please enter your locality manually.", "error");
          }
        },
        { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
      );
    });

    manualForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const label = areaInput.value.trim();
      const pincode = pinInput.value.trim();

      if (label.length < 2) {
        setStatus("Please enter a valid locality or city name.", "error");
        areaInput.focus();
        return;
      }
      if (pincode && !/^[1-9]\d{5}$/.test(pincode)) {
        setStatus("Please enter a valid 6-digit Indian PIN code or leave it blank.", "error");
        pinInput.focus();
        return;
      }

      saveLocation({ label, pincode });
      showToast(`Delivery location set to ${label}`, "success");
      closeModal();
    });

    backdrop.querySelectorAll(".loc-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const label = chip.dataset.label;
        const pincode = chip.dataset.pin;
        saveLocation({ label, pincode });
        showToast(`Delivery location set to ${label}`, "success");
        closeModal();
      });
    });

    return backdrop;
  }

  function openLocationModal() {
    const backdrop = ensureLocationModal();
    const saved = getSavedLocation();
    const areaInput = document.getElementById("loc-area-input");
    const pinInput = document.getElementById("loc-pin-input");
    const statusBox = document.getElementById("loc-status");

    if (statusBox) {
      statusBox.className = "loc-status";
      statusBox.textContent = "";
    }
    if (saved && areaInput) {
      areaInput.value = saved.label;
      if (pinInput) pinInput.value = saved.pincode || "";
    }

    backdrop.classList.add("open");
    const detectBtn = document.getElementById("loc-detect-btn");
    if (detectBtn) detectBtn.focus();
  }

  function initLocationSelector() {
    renderSavedLocation();
    const trigger = document.getElementById("location-trigger");
    if (trigger) {
      trigger.addEventListener("click", openLocationModal);
    }
  }

  Zepto.location = {
    getSavedLocation,
    saveLocation,
    openLocationModal,
    renderSavedLocation,
  };

  document.addEventListener("DOMContentLoaded", initLocationSelector);
})(window);
