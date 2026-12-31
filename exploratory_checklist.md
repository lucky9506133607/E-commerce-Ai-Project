# Exploratory Testing Checklist — WordPress & E-Commerce Websites

---

## 1. Product Search

### Search Functionality
- [ ] Verify the search bar is visible and accessible on all pages
- [ ] Search for a product by exact name and confirm correct results
- [ ] Search using partial keywords and verify relevant results appear
- [ ] Search with misspellings and check if "Did you mean…" suggestions appear
- [ ] Search for a product using its SKU or product ID
- [ ] Search with special characters (`&`, `%`, `<`, `>`, `"`, `'`) and verify no errors or XSS
- [ ] Submit an empty search query and confirm graceful handling
- [ ] Search for a product that does not exist and verify a "no results" message displays
- [ ] Verify search results pagination works correctly
- [ ] Test search auto-suggestions/autocomplete dropdown if present

### Filters & Sorting
- [ ] Apply category filters and confirm results update correctly
- [ ] Apply price range filters (min/max) and validate filtered results
- [ ] Apply multiple filters simultaneously and verify combined results
- [ ] Remove individual filters and confirm results update
- [ ] Clear all filters and confirm full results restore
- [ ] Sort results by price (low to high, high to low)
- [ ] Sort results by popularity, rating, newest, and relevance
- [ ] Verify filter counts match the actual number of displayed results
- [ ] Test filters with zero matching results — confirm messaging is clear
- [ ] Verify URL parameters update when filters are applied (deep-linkable)

---

## 2. Product Page

### Product Information
- [ ] Verify product title, description, and images load correctly
- [ ] Check that all product images display at correct resolution
- [ ] Test image gallery — thumbnails, zoom, lightbox, and swipe
- [ ] Verify product price displays correctly (currency symbol, decimals)
- [ ] Confirm sale/discount prices show original and reduced price
- [ ] Verify product availability/stock status is accurate
- [ ] Check that product SKU and categories display correctly
- [ ] Verify product tabs (Description, Additional Info, Reviews) function properly
- [ ] Confirm breadcrumb navigation is accurate and clickable

### Product Variations
- [ ] Select different product variations (size, color) and verify price updates
- [ ] Verify out-of-stock variations are visually indicated or disabled
- [ ] Confirm product image changes when a variation is selected
- [ ] Attempt to add a variable product without selecting all required options

### Reviews & Ratings
- [ ] Verify existing reviews and star ratings display correctly
- [ ] Submit a new review as a logged-in user
- [ ] Attempt to submit a review without a star rating
- [ ] Attempt to submit a review with an empty body
- [ ] Test review submission with special characters and long text
- [ ] Verify review moderation workflow (if reviews require approval)

### Related & Cross-Sell Products
- [ ] Verify related products section displays relevant items
- [ ] Verify upsell/cross-sell products display on the product page
- [ ] Click related product links and confirm navigation works

---

## 3. Add to Cart

### Cart Operations
- [ ] Add a simple product to the cart and verify cart count updates
- [ ] Add a variable product (with selected options) to the cart
- [ ] Add the same product multiple times and verify quantity increments
- [ ] Add multiple different products and confirm all appear in cart
- [ ] Update product quantity in the cart (increase and decrease)
- [ ] Set quantity to zero or use remove button — confirm item is removed
- [ ] Enter a negative or non-numeric quantity and verify validation
- [ ] Enter a quantity exceeding available stock and verify error message
- [ ] Verify cart persists after page refresh
- [ ] Verify cart persists after logging out and logging back in

### Cart Page
- [ ] Verify each line item shows correct name, image, price, and quantity
- [ ] Verify subtotal, taxes, and total calculations are accurate
- [ ] Apply a valid coupon code and confirm discount is applied
- [ ] Apply an expired or invalid coupon code and verify error message
- [ ] Apply multiple coupon codes (if allowed) and verify stacking behavior
- [ ] Remove a coupon and confirm price reverts
- [ ] Verify "Continue Shopping" link navigates back to shop
- [ ] Verify "Proceed to Checkout" button navigates to checkout
- [ ] Test the cart with a very large number of items (20+)
- [ ] Empty the entire cart and verify empty cart message displays

### Mini Cart / Cart Widget
- [ ] Verify mini cart icon updates item count in real-time
- [ ] Open mini cart dropdown and verify product details
- [ ] Remove an item from the mini cart and confirm update
- [ ] Click through mini cart to full cart page

---

## 4. Checkout Flow

### Guest & Account Checkout
- [ ] Complete checkout as a guest user (if enabled)
- [ ] Complete checkout as a logged-in user
- [ ] Verify "Create an account" option during checkout works
- [ ] Verify saved addresses auto-populate for returning customers
- [ ] Test login prompt during checkout for existing accounts

### Billing & Shipping Information
- [ ] Fill in all required billing fields and submit successfully
- [ ] Leave each required field empty one at a time — verify individual error messages
- [ ] Enter an invalid email format and verify validation
- [ ] Enter an invalid phone number and verify validation
- [ ] Enter an invalid zip/postal code for the selected country
- [ ] Test with international addresses (different countries, formats)
- [ ] Toggle "Ship to a different address" and verify additional fields appear
- [ ] Verify country/state dropdowns populate correctly

### Shipping Methods
- [ ] Verify available shipping methods display with correct rates
- [ ] Select different shipping methods and confirm total updates
- [ ] Verify free shipping threshold messaging (if applicable)
- [ ] Test with an address that has no available shipping options

### Payment Methods
- [ ] Complete payment with credit/debit card (test card numbers)
- [ ] Complete payment via PayPal or other gateway (if available)
- [ ] Complete payment via COD (Cash on Delivery) if enabled
- [ ] Attempt payment with an expired credit card
- [ ] Attempt payment with an invalid card number
- [ ] Attempt payment with insufficient funds (test scenario)
- [ ] Verify 3D Secure / SCA authentication flow if applicable
- [ ] Verify PCI compliance — card details not stored in plain text
- [ ] Cancel payment mid-flow and verify cart/order state

### Order Confirmation
- [ ] Verify order confirmation page displays correct order details
- [ ] Verify order confirmation email is received with correct info
- [ ] Verify order appears in "My Account > Orders" for logged-in users
- [ ] Verify order status is set correctly in WooCommerce admin
- [ ] Check that stock levels decrease after successful purchase
- [ ] Verify coupon usage count increments after use

### Edge Cases
- [ ] Submit the checkout form twice rapidly (double-click protection)
- [ ] Navigate back from payment page and re-submit
- [ ] Disconnect network during payment and verify graceful handling
- [ ] Test checkout with cart containing both physical and digital products
- [ ] Test checkout with a cart that has products becoming out-of-stock mid-checkout

---

## 5. WordPress Admin Dashboard

### General Admin
- [ ] Log in to `/wp-admin` with valid admin credentials
- [ ] Attempt login with incorrect credentials — verify error message
- [ ] Verify dashboard loads without PHP errors or warnings
- [ ] Check that WordPress version is current and update notices display
- [ ] Verify admin navigation menus function correctly
- [ ] Test admin search functionality in posts, pages, and products

### Content Management
- [ ] Create, edit, publish, and delete a blog post
- [ ] Create, edit, publish, and delete a page
- [ ] Upload media files (images, PDFs) and verify they display in the library
- [ ] Verify the Gutenberg/block editor loads and functions properly
- [ ] Test draft, pending review, and scheduled post statuses
- [ ] Verify categories and tags can be created, edited, and assigned

### WooCommerce Admin
- [ ] Navigate to WooCommerce > Orders and verify order list loads
- [ ] Open an individual order and verify all details are correct
- [ ] Change order status (Processing, Completed, Refunded) and save
- [ ] Issue a manual refund and verify it processes correctly
- [ ] Navigate to WooCommerce > Products and verify product list loads
- [ ] Create a new product with all fields and verify it appears on the frontend
- [ ] Edit an existing product and verify changes reflect on the frontend
- [ ] Delete a product and verify it is removed from the shop
- [ ] Verify WooCommerce settings pages load without errors
- [ ] Check WooCommerce > Status for system health issues
- [ ] Verify tax settings and shipping zone configurations

### User Management
- [ ] Create a new user with each role (Admin, Editor, Customer, etc.)
- [ ] Verify role-based access — customers cannot access admin pages
- [ ] Edit user profile and verify changes save
- [ ] Delete a user and verify reassignment of content

### Plugin & Theme Management
- [ ] Verify all active plugins are listed and show current versions
- [ ] Check for plugin update notifications
- [ ] Activate/deactivate a plugin and verify frontend impact
- [ ] Switch themes temporarily and verify no fatal errors
- [ ] Verify the active theme shows no broken customizer options

---

## 6. Mobile Responsiveness

### Layout & Navigation
- [ ] Test on multiple screen widths: 320px, 375px, 414px, 768px, 1024px
- [ ] Verify hamburger/mobile menu opens, navigates, and closes correctly
- [ ] Verify all navigation links are tappable with adequate hit targets (min 44x44px)
- [ ] Check that no horizontal scrollbar appears on any page
- [ ] Verify text is readable without pinch-to-zoom
- [ ] Verify images scale proportionally and do not overflow containers
- [ ] Test landscape and portrait orientations on tablets and phones

### Touch Interactions
- [ ] Test swipe gestures on image carousels and galleries
- [ ] Verify dropdown menus and accordions work with touch
- [ ] Test pinch-to-zoom on product images
- [ ] Verify modals and popups are usable and dismissable on mobile
- [ ] Test form input fields — verify virtual keyboard does not obscure inputs

### Mobile-Specific Features
- [ ] Verify click-to-call links on phone numbers work
- [ ] Verify maps are interactive on mobile
- [ ] Test sticky header/footer behavior during scroll
- [ ] Verify mobile-specific CTAs (e.g., sticky "Add to Cart" bar)
- [ ] Test checkout flow end-to-end on a mobile device
- [ ] Verify mobile payment options (Apple Pay, Google Pay) if available

### Cross-Browser (Mobile)
- [ ] Test on Safari (iOS)
- [ ] Test on Chrome (Android)
- [ ] Test on Samsung Internet Browser
- [ ] Test on Firefox Mobile

---

## 7. Broken Links

### Internal Links
- [ ] Verify all main navigation links resolve to valid pages
- [ ] Verify all footer links resolve to valid pages
- [ ] Check sidebar widget links (categories, recent posts, archives)
- [ ] Verify breadcrumb links are correct and functional
- [ ] Check all links within blog post and page content
- [ ] Verify product category and tag archive links work
- [ ] Test pagination links on shop, blog, and search results pages

### External Links
- [ ] Verify social media icon links open correct profiles in new tabs
- [ ] Check outbound links in blog posts and pages
- [ ] Verify partner/affiliate links are functional
- [ ] Check links in the footer (privacy policy, terms, external resources)

### Media & Resources
- [ ] Verify all images load (no broken image icons)
- [ ] Check for broken CSS or JS file references (browser console)
- [ ] Verify downloadable product links work after purchase
- [ ] Check embedded videos (YouTube, Vimeo) play correctly
- [ ] Verify favicon loads correctly

### Redirects & Error Pages
- [ ] Navigate to a non-existent URL and verify custom 404 page displays
- [ ] Verify 301 redirects from old URLs work (if applicable)
- [ ] Test trailing slash and non-trailing slash URL variants
- [ ] Verify canonical URLs are set correctly (view page source)
- [ ] Check for redirect loops or chains (use browser dev tools Network tab)

### Automated Scan
- [ ] Run a site-wide broken link scan (e.g., Screaming Frog, W3C Link Checker)
- [ ] Document and categorize all 404 errors found
- [ ] Verify XML sitemap links all resolve to live pages
- [ ] Check robots.txt for unintended blocks

---

## 8. Accessibility Checks

### Keyboard Navigation
- [ ] Tab through the entire page — verify logical focus order
- [ ] Verify all interactive elements are reachable via keyboard
- [ ] Verify focus indicator is visible on all focusable elements
- [ ] Test skip-to-content link at the top of the page
- [ ] Verify dropdown menus are operable with keyboard (Enter, Escape, Arrow keys)
- [ ] Verify modals trap focus and can be closed with Escape
- [ ] Complete the full checkout flow using only the keyboard

### Screen Reader Compatibility
- [ ] Verify all images have meaningful `alt` text (or empty `alt=""` for decorative)
- [ ] Verify form fields have associated `<label>` elements
- [ ] Verify ARIA landmarks are present (`main`, `nav`, `banner`, `contentinfo`)
- [ ] Verify heading hierarchy is logical (h1 > h2 > h3, no skipped levels)
- [ ] Verify dynamic content updates announce to screen readers (ARIA live regions)
- [ ] Test with VoiceOver (macOS/iOS) or NVDA/JAWS (Windows)
- [ ] Verify link text is descriptive (no "click here" or "read more" without context)

### Visual & Color
- [ ] Verify color contrast meets WCAG 2.1 AA (4.5:1 for text, 3:1 for large text)
- [ ] Verify information is not conveyed by color alone (e.g., error states)
- [ ] Test with browser zoom at 200% — verify no content is lost or overlapping
- [ ] Test with high-contrast mode enabled
- [ ] Verify text resizes properly when browser font size is increased
- [ ] Check for flashing/blinking content (must not flash more than 3 times/second)

### Forms & Inputs
- [ ] Verify all form error messages are descriptive and associated with fields
- [ ] Verify required fields are indicated both visually and programmatically
- [ ] Verify error messages appear on form submission, not just on blur
- [ ] Verify CAPTCHA has an accessible alternative
- [ ] Test autocomplete attributes on address and payment fields

### Media & Documents
- [ ] Verify videos have captions or transcripts
- [ ] Verify audio content has transcripts
- [ ] Verify PDFs are tagged and accessible
- [ ] Verify animations can be paused (respect `prefers-reduced-motion`)

### Automated Scan
- [ ] Run axe DevTools or Lighthouse accessibility audit
- [ ] Run WAVE (Web Accessibility Evaluation Tool) scan
- [ ] Document all violations by severity (Critical, Serious, Moderate, Minor)
- [ ] Verify WCAG 2.1 Level AA compliance across key user flows

---

## Test Environment Notes

| Item                | Value |
|---------------------|-------|
| Site URL            |       |
| WordPress Version   |       |
| WooCommerce Version |       |
| Theme               |       |
| Browser(s) Tested   |       |
| Device(s) Tested    |       |
| Tester Name         |       |
| Date                |       |

---

> **Usage:** Copy this checklist into your test management tool or print it. Check off items as you test. Add notes for any defects found alongside each item.
