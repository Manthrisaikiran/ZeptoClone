(function (window) {
  "use strict";

  const Zepto = (window.Zepto = window.Zepto || {});
  const BASE_URL = "https://dummyjson.com";

  const CATEGORY_THUMBNAILS = {
    beauty: "https://cdn.dummyjson.com/product-images/beauty/essence-mascara-lash-princess/1.webp",
    fragrances: "https://cdn.dummyjson.com/product-images/fragrances/calvin-klein-ck-one/1.webp",
    furniture: "https://cdn.dummyjson.com/product-images/furniture/annibale-colombo-bed/1.webp",
    groceries: "https://cdn.dummyjson.com/product-images/groceries/apple/1.webp",
    "home-decoration": "https://cdn.dummyjson.com/product-images/home-decoration/decoration-swing/1.webp",
    "kitchen-accessories": "https://cdn.dummyjson.com/product-images/kitchen-accessories/bamboo-spatula/1.webp",
    laptops: "https://cdn.dummyjson.com/product-images/laptops/apple-macbook-pro-14-inch-space-grey/1.webp",
    "mens-shirts": "https://cdn.dummyjson.com/product-images/mens-shirts/blue-&-black-check-shirt/1.webp",
    "mens-shoes": "https://cdn.dummyjson.com/product-images/mens-shoes/nike-air-jordan-1-red-and-black/1.webp",
    "mens-watches": "https://cdn.dummyjson.com/product-images/mens-watches/brown-leather-belt-watch/1.webp",
    "mobile-accessories": "https://cdn.dummyjson.com/product-images/mobile-accessories/amazon-echo-plus/1.webp",
    motorcycle: "https://cdn.dummyjson.com/product-images/motorcycle/generic-motorcycle/1.webp",
    "skin-care": "https://cdn.dummyjson.com/product-images/skin-care/attitude-super-leaves-hand-soap/1.webp",
    smartphones: "https://cdn.dummyjson.com/product-images/smartphones/iphone-5s/1.webp",
    "sports-accessories": "https://cdn.dummyjson.com/product-images/sports-accessories/american-football/1.webp",
    sunglasses: "https://cdn.dummyjson.com/product-images/sunglasses/black-sun-glasses/1.webp",
    tablets: "https://cdn.dummyjson.com/product-images/tablets/ipad-mini-2021-starlight/1.webp",
    tops: "https://cdn.dummyjson.com/product-images/tops/blue-frock/1.webp",
    vehicle: "https://cdn.dummyjson.com/product-images/vehicle/300-touring/1.webp",
    "womens-bags": "https://cdn.dummyjson.com/product-images/womens-bags/blue-women's-handbag/1.webp",
    "womens-dresses": "https://cdn.dummyjson.com/product-images/womens-dresses/black-women's-gown/1.webp",
    "womens-jewellery": "https://cdn.dummyjson.com/product-images/womens-jewellery/green-crystal-earring/1.webp",
    "womens-shoes": "https://cdn.dummyjson.com/product-images/womens-shoes/black-&-brown-slipper/1.webp",
    "womens-watches": "https://cdn.dummyjson.com/product-images/womens-watches/rolex-datejust-women/1.webp",
  };

  let categoriesPromise = null;
  let allProductsPromise = null;

  async function requestJson(url, options = {}) {
    const response = await fetch(url, {
      ...options,
      headers: { Accept: "application/json", ...(options.headers || {}) },
    });
    if (!response.ok) {
      throw new Error(`Request failed (${response.status})`);
    }
    return response.json();
  }

  async function fetchCategories() {
    if (categoriesPromise) return categoriesPromise;

    categoriesPromise = (async () => {
      try {
        const list = await requestJson(`${BASE_URL}/products/categories`);
        return list.map((entry) => {
          const slug = typeof entry === "string" ? entry : entry.slug;
          const name =
            typeof entry === "string"
              ? entry.replace(/-/g, " ")
              : entry.name || slug.replace(/-/g, " ");
          return {
            slug,
            name,
            thumbnail: CATEGORY_THUMBNAILS[slug] || Zepto.config.IMAGE_FALLBACK,
          };
        });
      } catch (err) {
        categoriesPromise = null;
        throw err;
      }
    })();

    return categoriesPromise;
  }

  async function fetchProducts({ limit = 24, skip = 0, signal } = {}) {
    const data = await requestJson(`${BASE_URL}/products?limit=${limit}&skip=${skip}`, {
      signal,
    });
    const products = (data.products || [])
      .map(Zepto.utils.normalizeApiProduct)
      .filter(Boolean);
    return {
      products,
      total: Number(data.total || products.length),
    };
  }

  async function fetchAllProducts() {
    if (allProductsPromise) return allProductsPromise;
    allProductsPromise = (async () => {
      try {
        const { products } = await fetchProducts({ limit: 194, skip: 0 });
        return products;
      } catch (err) {
        allProductsPromise = null;
        throw err;
      }
    })();
    return allProductsPromise;
  }

  async function fetchProductsByCategory(slug, { signal } = {}) {
    const safeSlug = encodeURIComponent(slug);
    const data = await requestJson(`${BASE_URL}/products/category/${safeSlug}?limit=100`, {
      signal,
    });
    const products = (data.products || [])
      .map(Zepto.utils.normalizeApiProduct)
      .filter(Boolean);
    return {
      products,
      total: Number(data.total || products.length),
    };
  }

  async function searchProducts(query, { signal, limit = 30, skip = 0 } = {}) {
    const data = await requestJson(
      `${BASE_URL}/products/search?q=${encodeURIComponent(query)}&limit=${limit}&skip=${skip}`,
      { signal }
    );
    const products = (data.products || [])
      .map(Zepto.utils.normalizeApiProduct)
      .filter(Boolean);
    return {
      products,
      total: Number(data.total || products.length),
    };
  }

  async function fetchProductById(id) {
    const data = await requestJson(`${BASE_URL}/products/${encodeURIComponent(id)}`);
    return Zepto.utils.normalizeApiProduct(data);
  }

  Zepto.api = {
    fetchCategories,
    fetchProducts,
    fetchAllProducts,
    fetchProductsByCategory,
    searchProducts,
    fetchProductById,
    CATEGORY_THUMBNAILS,
  };
})(window);
