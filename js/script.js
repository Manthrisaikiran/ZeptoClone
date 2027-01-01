(function (window) {
  "use strict";

  const Zepto = (window.Zepto = window.Zepto || {});
  const { escapeHtml } = Zepto.utils;

  function initHeroCarousel() {
    const carousel = document.getElementById("hero-carousel");
    const track = document.getElementById("hero-track");
    const dotsWrap = document.getElementById("hero-dots");
    const prevBtn = document.getElementById("hero-prev");
    const nextBtn = document.getElementById("hero-next");

    if (!carousel || !track) return;

    const slides = track.querySelectorAll(".hero-slide");
    if (slides.length <= 1) return;

    let currentIndex = 0;
    let timerId = null;

    const goTo = (index) => {
      currentIndex = (index + slides.length) % slides.length;
      track.style.transform = `translateX(-${currentIndex * 100}%)`;
      if (dotsWrap) {
        dotsWrap.querySelectorAll(".hero-dot").forEach((dot, idx) => {
          dot.classList.toggle("active", idx === currentIndex);
          dot.setAttribute("aria-selected", idx === currentIndex ? "true" : "false");
        });
      }
    };

    const startAuto = () => {
      stopAuto();
      timerId = setInterval(() => goTo(currentIndex + 1), 4500);
    };

    const stopAuto = () => {
      if (timerId) {
        clearInterval(timerId);
        timerId = null;
      }
    };

    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        goTo(currentIndex - 1);
        startAuto();
      });
    }

    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        goTo(currentIndex + 1);
        startAuto();
      });
    }

    if (dotsWrap) {
      dotsWrap.querySelectorAll(".hero-dot").forEach((dot, idx) => {
        dot.addEventListener("click", () => {
          goTo(idx);
          startAuto();
        });
      });
    }

    carousel.addEventListener("mouseenter", stopAuto);
    carousel.addEventListener("mouseleave", startAuto);
    carousel.addEventListener("focusin", stopAuto);
    carousel.addEventListener("focusout", startAuto);

    startAuto();
  }

  async function loadCategories() {
    const container = document.getElementById("category-items");
    if (!container) return;

    container.innerHTML = Array.from({ length: 24 })
      .map(
        () => `
        <div class="category-card" aria-hidden="true">
          <div class="skeleton category-img-wrap"></div>
          <div class="skeleton skeleton-line short" style="height:1.9rem;"></div>
        </div>
      `
      )
      .join("");

    try {
      const categories = await Zepto.api.fetchCategories();
      container.innerHTML = categories
        .map(
          (cat) => `
          <a class="category-card" href="./category.html?cat=${encodeURIComponent(cat.slug)}">
            <div class="category-img-wrap">
              <img
                src="${escapeHtml(cat.thumbnail)}"
                alt="${escapeHtml(cat.name)}"
                width="70"
                height="70"
                loading="lazy"
                onerror="this.onerror=null;this.src='${Zepto.config.IMAGE_FALLBACK}';"
              >
            </div>
            <span class="category-name">${escapeHtml(cat.name)}</span>
          </a>
        `
        )
        .join("");

      container.addEventListener("click", (e) => {
        const card = e.target.closest(".category-card[href]");
        if (!card || !Zepto.analytics) return;
        const slug = new URL(card.href, window.location.origin).searchParams.get("cat");
        const name = card.querySelector(".category-name")?.textContent?.trim();
        if (slug) Zepto.analytics.trackCategorySelected(slug, name, "home_grid");
      });
    } catch {
      Zepto.ui.renderStateCard(container, {
        icon: "fa-triangle-exclamation",
        title: "Could not load categories",
        message: "Please check your internet connection and try again.",
        actionText: "Retry",
        onAction: loadCategories,
      });
    }
  }

  async function loadHomeProductSections() {
    const popularGrid = document.getElementById("popular-products-grid");
    const dealsGrid = document.getElementById("discounted-products-grid");
    if (!popularGrid && !dealsGrid) return;

    if (popularGrid) {
      Zepto.ui.renderSkeletonGrid(popularGrid, 8);
      Zepto.ui.bindProductGridEvents(popularGrid);
    }
    if (dealsGrid) {
      Zepto.ui.renderSkeletonGrid(dealsGrid, 8);
      Zepto.ui.bindProductGridEvents(dealsGrid);
    }

    try {
      const allProducts = await Zepto.api.fetchAllProducts();

      if (popularGrid) {
        const popular = [...allProducts]
          .filter((p) => p.stock > 0)
          .sort((a, b) => b.rating - a.rating)
          .slice(0, 8);
        popularGrid.innerHTML = popular.map(Zepto.ui.renderProductCard).join("");
        if (Zepto.analytics) {
          Zepto.analytics.trackViewItemList("popular_products", "Popular Products", popular);
        }
      }

      if (dealsGrid) {
        const deals = [...allProducts]
          .filter((p) => p.stock > 0 && p.discountPercentage > 0)
          .sort((a, b) => b.discountPercentage - a.discountPercentage)
          .slice(0, 8);
        dealsGrid.innerHTML = deals.map(Zepto.ui.renderProductCard).join("");
        if (Zepto.analytics) {
          Zepto.analytics.trackViewItemList("discounted_deals", "Top Discounted Deals", deals);
        }
      }
    } catch {
      const errorConfig = {
        icon: "fa-wifi",
        title: "Unable to load products",
        message: "We had trouble fetching the latest catalog. Please try again.",
        actionText: "Retry",
        onAction: loadHomeProductSections,
      };
      if (popularGrid) Zepto.ui.renderStateCard(popularGrid, errorConfig);
      if (dealsGrid) Zepto.ui.renderStateCard(dealsGrid, errorConfig);
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    initHeroCarousel();
    loadCategories();
    loadHomeProductSections();
  });
})(window);
