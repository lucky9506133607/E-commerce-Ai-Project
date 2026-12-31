# WordPress Test Cases

---

| ID | Test Case | Category | Severity |
|----|-----------|----------|----------|
| TC_01 | Verify that there are no PHP/JS errors or deprecation warnings in the browser console | JavaScript | High |
| TC_02 | Check that all pages return valid HTTP responses (no broken or missing pages) | Functionality | Critical |
| TC_03 | Confirm favicon renders correctly across all modern browsers and devices | UI | Low |
| TC_04 | Verify that all images load without 404 errors and use optimized formats (WebP preferred) | Performance | High |
| TC_05 | Ensure lazy loading is implemented for off-screen images and iframes | Performance | Medium |
| TC_06 | Ensure H2–H6 tags follow consistent styling as per design | UI | Medium |
| TC_07 | Dropdowns should appear on hover/click and not overlap other content | Functionality | High |
| TC_08 | On tablet/mobile, hamburger icon must appear in header | Responsive | Critical |
| TC_09 | Sticky menu remains at top during scroll and does not block content or cause jump | UI | High |
| TC_10 | Every nav item should link to a valid destination (no 404s) | Navigation | Critical |
| TC_11 | External links must open in new tab and include rel="noopener noreferrer" | Security | High |
| TC_12 | Each inner page must have a distinct and descriptive H1 (not duplicated from homepage or other pages) | SEO | High |
| TC_13 | Main content areas must be managed via Gutenberg/Elementor and not hardcoded | Functionality | Medium |
| TC_14 | Ensure navigation website main logo is clickable and redirects to the home page | Navigation | Critical |

---

## Detailed Test Cases

---

### TC_01 — No PHP/JS Errors or Deprecation Warnings
- **Category:** JavaScript
- **Severity:** High
- **Steps:**
  1. Open each page in the browser.
  2. Open browser DevTools → Console tab.
  3. Check for any red errors or yellow deprecation warnings.
- **Expected:** Console shows zero PHP errors, zero JS errors, and zero deprecation warnings on all pages.

---

### TC_02 — All Pages Return Valid HTTP Responses
- **Category:** Functionality
- **Severity:** Critical
- **Steps:**
  1. Navigate to every page linked in the site's navigation and sitemap.
  2. Open DevTools → Network tab and observe the HTTP status codes.
- **Expected:** Every page returns a 200 OK response. No 404, 500, or redirect loop responses.

---

### TC_03 — Favicon Renders Correctly
- **Category:** UI
- **Severity:** Low
- **Steps:**
  1. Open the site in Chrome, Firefox, Safari, and Edge.
  2. Observe the browser tab for the favicon icon.
  3. Check on desktop and mobile browsers.
- **Expected:** Favicon is visible and correctly branded across all tested browsers and devices.

---

### TC_04 — All Images Load Without 404 Errors and Use Optimized Formats
- **Category:** Performance
- **Severity:** High
- **Steps:**
  1. Open each page and inspect all images visually.
  2. Open DevTools → Network tab → filter by "Img".
  3. Check status codes and file formats for each image request.
- **Expected:** All images return 200 OK. Images are served in WebP format where possible. No broken image icons visible.

---

### TC_05 — Lazy Loading Implemented for Off-Screen Images and Iframes
- **Category:** Performance
- **Severity:** Medium
- **Steps:**
  1. Open DevTools → Network tab → filter by "Img" and "Media".
  2. Load the page and verify only above-the-fold images load immediately.
  3. Scroll down and confirm off-screen images load as they enter the viewport.
  4. Inspect `<img>` and `<iframe>` elements for `loading="lazy"` attribute.
- **Expected:** Off-screen images and iframes have `loading="lazy"` attribute. They do not load until scrolled into view.

---

### TC_06 — H2–H6 Tags Follow Consistent Styling
- **Category:** UI
- **Severity:** Medium
- **Steps:**
  1. Open multiple pages (homepage, inner pages, blog posts).
  2. Inspect H2, H3, H4, H5, H6 heading elements visually and via DevTools.
  3. Compare font size, weight, colour, and spacing against the design specification.
- **Expected:** All heading levels (H2–H6) use consistent typography and spacing as defined in the design system across all pages.

---

### TC_07 — Dropdowns Appear on Hover/Click and Do Not Overlap Other Content
- **Category:** Functionality
- **Severity:** High
- **Steps:**
  1. Hover over (desktop) or tap (mobile) each navigation item that has a dropdown.
  2. Observe the dropdown menu appearing.
  3. Check that the dropdown does not overlap or hide page content, buttons, or other UI elements.
  4. Move cursor away / tap elsewhere and confirm dropdown closes.
- **Expected:** Dropdown menus open correctly on hover/click, display above page content with correct z-index, and close when dismissed.

---

### TC_08 — Hamburger Icon Appears on Tablet and Mobile
- **Category:** Responsive
- **Severity:** Critical
- **Steps:**
  1. Resize browser to 768px width (tablet) and 375px width (mobile).
  2. Or open on a physical tablet/mobile device.
  3. Observe the header navigation.
- **Expected:** The full desktop navigation is hidden and a hamburger/menu icon is visible in the header. Tapping the icon opens the mobile navigation menu.

---

### TC_09 — Sticky Menu Stays at Top During Scroll and Does Not Block Content
- **Category:** UI
- **Severity:** High
- **Steps:**
  1. Load any page with sufficient content to scroll.
  2. Scroll down the page slowly.
  3. Observe the navigation header position.
  4. Verify that page content beneath the sticky menu is not hidden or obscured.
- **Expected:** The navigation sticks to the top of the viewport during scroll. No content is hidden behind the sticky header. No layout jump occurs when the sticky state activates.

---

### TC_10 — Every Nav Item Links to a Valid Destination (No 404s)
- **Category:** Navigation
- **Severity:** Critical
- **Steps:**
  1. Click every item in the main navigation (including dropdowns).
  2. Note the destination URL and HTTP response.
  3. Repeat for footer navigation links.
- **Expected:** Every navigation link resolves to a valid page with a 200 OK response. No nav item leads to a 404, blank page, or error page.

---

### TC_11 — External Links Open in New Tab with rel="noopener noreferrer"
- **Category:** Security
- **Severity:** High
- **Steps:**
  1. Identify all outbound/external links across the site (content, footer, social icons).
  2. Click each external link and observe whether it opens in a new tab.
  3. Inspect the `<a>` element in DevTools and check for `target="_blank"` and `rel="noopener noreferrer"`.
- **Expected:** All external links open in a new browser tab. Each link includes both `target="_blank"` and `rel="noopener noreferrer"` attributes to prevent tabnapping and referrer leakage.

---

### TC_12 — Each Inner Page Has a Distinct and Descriptive H1
- **Category:** SEO
- **Severity:** High
- **Steps:**
  1. Visit the homepage and note the H1 text.
  2. Navigate to each inner page (About, Services, Blog, Contact, etc.).
  3. Inspect the H1 element on each page.
  4. Verify H1 text is unique and descriptive — not copied from the homepage or another page.
- **Expected:** Every page has exactly one H1 tag. Each H1 is unique, descriptive, and relevant to that page's content. No two pages share the same H1 text.

---

### TC_13 — Main Content Areas Managed via Gutenberg/Elementor (Not Hardcoded)
- **Category:** Functionality
- **Severity:** Medium
- **Steps:**
  1. Log in to the WordPress admin (`/wp-admin`).
  2. Open key pages (homepage, About, Services) in the Gutenberg or Elementor editor.
  3. Verify that content (text, images, sections) is editable via the page builder.
  4. Make a minor test edit, save, and confirm the change reflects on the frontend.
- **Expected:** All main content areas are built and editable using Gutenberg blocks or Elementor widgets. No content is hardcoded in theme template files that cannot be edited via the CMS.

---

### TC_14 — Navigation Logo is Clickable and Redirects to Home Page
- **Category:** Navigation
- **Severity:** Critical
- **Steps:**
  1. Navigate to any inner page (e.g. About, Contact, a blog post).
  2. Click on the website logo in the main navigation header.
  3. Observe the resulting URL and page.
- **Expected:** Clicking the logo from any page redirects the user to the site homepage (`/`). The logo link is functional and not broken.
