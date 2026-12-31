# Zepto Clone — Quick-Commerce Storefront

A responsive, static frontend quick-commerce e-commerce web application inspired by 10-minute delivery platforms, built using pure HTML5, CSS3, and Vanilla JavaScript (ES6+).

> **Disclaimer:** This is an independent educational and portfolio project. It is **not** affiliated with, endorsed by, or connected to Zepto (Kiranakart Technologies Pvt. Ltd.) in any way. All product data is fetched from a public demo API, and all checkout/order flows are simulated.

---

## Overview

This storefront delivers a complete multi-page quick-commerce shopping experience without any frameworks, build steps, or backend servers. Shoppers can browse dynamic product categories, search with debounced live suggestions, inspect multi-image product details, manage their wishlist and shopping cart with live INR bill calculations, choose or detect a delivery locality, and complete a simulated Cash-on-Delivery demo checkout.

---

## Features

- **Home Page (`index.html`)**:
  - Sticky responsive navigation bar with brand logo, delivery locality picker, live search bar, wishlist badge, and cart badge
  - Interactive promotional hero banner carousel
  - Dynamic 24-category grid fetched from DummyJSON
  - Curated **Popular Products** (top-rated) and **Top Discounted Deals** sections
- **Product Listing (`products.html`)**:
  - Paginated product catalog (`Load More`) with skeleton loaders and retry handling
  - Debounced real-time search with `AbortController` and sequence guards to prevent stale results
  - Category filter, price/discount/rating sorting, and In-Stock Only toggle
- **Category Browsing (`category.html`)**:
  - URL-driven category pages (`category.html?cat=<slug>`) supporting direct links and page refreshes
  - Horizontal category switcher pills
  - Sidebar filters: Sort By, dynamic Max Price range slider in INR (`₹`), In-Stock Only, and Reset Filters
- **Product Details Modal**:
  - Multi-image gallery with thumbnail switcher, brand, category, description, rating, stock indicator, quantity selector, Add to Cart, and Wishlist toggle
- **Shopping Cart (`cart.html`)**:
  - Add, increment, decrement (enforcing available stock), remove item, and Clear Cart with confirmation modal
  - Accurate live Bill Details: Item Subtotal (MRP), Product Discount (never double-counted), Delivery Charges (Free on orders `>= ₹149`, otherwise `₹25`), Platform Fee (`₹5`), and Grand Total
  - Persistent cart state in `localStorage`
- **Wishlist (`wishlist.html`)**:
  - Save/remove products across all pages with synced navbar counter
  - Move items directly to Cart while respecting stock limits
- **Delivery Location Selector (`js/location.js`)**:
  - Triggered only on user click (never auto-prompts on page load)
  - Supports browser Geolocation + HTTPS reverse geocoding, preset Indian localities, and manual locality + PIN code entry
  - Graceful handling of permission denial and API errors
- **Demo Checkout (`checkout.html`)**:
  - Validated customer form (Name, 10-digit Indian mobile number, Address, 6-digit PIN code)
  - Cash on Delivery (Demo) option — no real payment details collected or stored
  - Generates unique demo order ID and estimated delivery time, then clears **only** `cartItems` while preserving `wishlistItems` and `userLocation`

---

## Technologies Used

- **HTML5** (Semantic markup, SEO meta tags, Open Graph metadata, accessible ARIA attributes)
- **CSS3** (CSS Custom Properties, Flexbox, CSS Grid, responsive media queries from `320px` to `1920px+`)
- **Vanilla JavaScript (ES6+)** (`Fetch API`, `AbortController`, `URLSearchParams`, `localStorage`, `sessionStorage`, Geolocation API)
- **Icons & Fonts**: Font Awesome 6.7.2 (CDN) and Google Fonts (`Poppins`)

---

## Project Structure

```text
Zepto-Clone-main/
├── index.html
├── products.html
├── category.html
├── cart.html
├── wishlist.html
├── checkout.html
├── css/
│   ├── common.css
│   ├── style.css
│   ├── products.css
│   ├── category.css
│   ├── cart.css
│   ├── wishlist.css
│   └── checkout.css
├── js/
│   ├── common.js
│   ├── api.js
│   ├── script.js
│   ├── products.js
│   ├── category.js
│   ├── cart.js
│   ├── wishlist.js
│   ├── location.js
│   └── checkout.js
├── assets/
│   ├── images/
│   │   ├── hero-background-1.webp
│   │   └── hero-background-2.webp
│   └── icons/
│       └── zepto-favicon.webp
├── .gitignore
└── README.md
```

---

## Local Installation & Running the Project

No `npm install`, bundler, or backend server is required.

1. **Clone the repository:**
   ```bash
   git clone https://github.com/<your-username>/<your-repo-name>.git
   cd <your-repo-name>
   ```

2. **Serve via any static HTTP server:**
   - Using Python 3:
     ```bash
     python -m http.server 5500
     ```
   - Or using Node.js (`serve`):
     ```bash
     npx serve .
     ```
   - Or using the VS Code **Live Server** extension (`Right-click index.html -> Open with Live Server`).

3. Open `http://localhost:5500` in your browser.

---

## API & Currency Conversion Information

- **Product Catalog API**: [DummyJSON Products API](https://dummyjson.com/docs/products) (`https://dummyjson.com/products`, `/products/categories`, `/products/category/:slug`, `/products/search?q=...`)
- **Reverse Geocoding API**: [OpenStreetMap Nominatim](https://nominatim.openstreetmap.org/) (`https://nominatim.openstreetmap.org/reverse`) for user-initiated geolocation lookup
- **Demo Currency Rule**: DummyJSON returns product prices in USD. This app applies a consistent demo conversion rate of **`1 USD = ₹85`** (`Math.round(usdPrice * 85)` for MRP, then applies `discountPercentage` once to compute selling price).

---

## Vercel Deployment Instructions

This project is configured for zero-config static deployment on Vercel:

1. Push the repository to GitHub.
2. Log in to [Vercel](https://vercel.com) and click **Add New Project**.
3. Import your GitHub repository.
4. Use the following project settings:
   - **Framework Preset:** `Other`
   - **Root Directory:** `./`
   - **Build Command:** *(leave empty)*
   - **Output Directory:** `.` *(or leave empty)*
   - **Install Command:** *(leave empty)*
5. Click **Deploy**.

---

## Project Limitations

- Uses DummyJSON's mock catalog (includes non-grocery categories alongside groceries) and a fixed demo USD-to-INR conversion rate (`₹85`).
- No backend database, user authentication, or persistent server-side order history.
- Checkout is a frontend-only simulation; no real payments or deliveries occur.
- Browser Geolocation reverse lookup depends on OpenStreetMap Nominatim rate limits and user permission.

---

## Author

**Manthri Sai Kiran**
