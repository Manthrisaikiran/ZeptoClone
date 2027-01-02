# Zepto Clone

[![Static Site & Browser CI](https://github.com/Manthrisaikiran/ZeptoClone/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Manthrisaikiran/ZeptoClone/actions/workflows/ci.yml)

A responsive shopping demo built by [Manthri Sai Kiran](https://github.com/Manthrisaikiran) with HTML, CSS and vanilla JavaScript. Browse a live mock catalog, compare prices, save products and try a simulated checkout. The storefront runs entirely in the browser.

**[Open the live demo](https://zepto-clone-saikiran.vercel.app/)** · [Browse groceries](https://zepto-clone-saikiran.vercel.app/category.html?cat=groceries) · [Run locally](#run-locally) · [Architecture](#architecture)

![Desktop storefront with a promotional carousel, search bar and shopping categories](docs/screenshots/storefront.jpg)

## Try the shopping flow

1. Open **Groceries**, select **In Stock Only** and set a maximum price. The category URL survives a refresh.
2. Open a product, change its quantity and add it to both the cart and wishlist.
3. Refresh the cart and check the item quantities, discounts and fees.
4. Complete the demo checkout with fictional details. The cart clears while your wishlist and saved locality remain.

| Filter the catalog | Inspect a product |
| --- | --- |
| [![Groceries with category tabs, sorting controls and an INR price slider](docs/screenshots/groceries.jpg)](docs/screenshots/groceries.jpg) | [![Apple details with stock, price, quantity and wishlist controls](docs/screenshots/apple-details.jpg)](docs/screenshots/apple-details.jpg) |

## Architecture

Vercel serves a separate HTML page for each view. Shared JavaScript handles the catalog, navigation and browser storage. The example below shows what happens when someone adds an item.

```mermaid
flowchart TD
    A[Open a category] --> B[Read category from URL]
    B --> C[Fetch products from DummyJSON]
    C --> D{Request successful?}
    D -->|Yes| E[Render product cards]
    D -->|No| F[Show retry option]
    F -->|Retry| C
    E --> G[Add item within stock limit]
    G --> H[Save cart in localStorage]
    H --> I[Update cart count and quantities]
```

| Area | Implementation |
| --- | --- |
| Views | `index.html`, `products.html`, `category.html`, `wishlist.html`, `cart.html`, `checkout.html` and a custom `404.html` |
| Layout | Shared styles in `css/common.css` plus page-specific styles for responsive grids, forms and dialogs |
| Catalog | `js/api.js` fetches [DummyJSON products](https://dummyjson.com/docs/products). Debounced search cancels superseded requests so older responses cannot overwrite newer results. |
| Shopping state | `js/common.js` and page scripts share cart, wishlist and locality data across pages in the same browser. Checkout clears only the cart. |
| Location | `js/location.js` supports manual entry and optional browser geolocation with OpenStreetMap Nominatim reverse lookup. |
| Analytics | `js/analytics.js` manages separate choices for Google Analytics 4 and Microsoft Clarity. Visitors can reopen **Analytics Preferences** in the footer. |

### Pricing and demo boundaries

Prices use a fixed demo conversion of **₹85 per US dollar**. The cart applies each product discount once and lists delivery and platform fees separately. Catalog availability and prices depend on the mock API.

This independent educational project is unaffiliated with Zepto. Checkout simulates cash on delivery. It creates no real orders, payments or deliveries. There are no user accounts or server-side order histories. Use fictional checkout details.

## Run locally

Install Git and Python 3. Run the following in PowerShell or a terminal with Python available as `python`.

```sh
git clone https://github.com/Manthrisaikiran/ZeptoClone.git
cd ZeptoClone
python -m http.server 5500 --bind 127.0.0.1
```

Open [http://127.0.0.1:5500/](http://127.0.0.1:5500/). Press **Ctrl+C** to stop the server. On Windows, try `py` in place of `python` if needed.

No npm install, API key or build command is required to run the storefront. An internet connection is needed for the catalog and remote images.

## Quality checks and deployment

- **Continuous integration** — [GitHub Actions](.github/workflows/ci.yml) checks JavaScript, CSS, HTML, internal paths, assets and SEO files, then runs Playwright smoke tests. [View workflow runs](https://github.com/Manthrisaikiran/ZeptoClone/actions).
- **Search discovery** — [robots.txt](robots.txt) points to the [sitemap](sitemap.xml). The homepage, catalog and category landing page are listed. Cart, wishlist and checkout pages use `noindex`.
- **Hosting** — Import the repository into Vercel, choose **Other**, keep the repository root as the project directory and leave build and install commands empty. The static files are served from the root.
- **Testing a deployment** — Visit a missing path to check the custom 404 page. Test shopping with optional analytics disabled, then verify consent changes and checkout recording exclusion separately.

If you fork the project, replace the production domain, canonical URLs, analytics IDs and site verification files with your own settings before publishing.
