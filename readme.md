# Ezequiel García Gilabert - Personal Portfolio

Welcome to the repository for my personal portfolio and landing page. This project is a modern, fully responsive website built with clean web standards, featuring dynamic animations, a custom interactive retro TV, and a seamless theme switcher. The JavaScript is structured using native ES6 Modules for better maintainability and performance.

## Features

* **Responsive Design:** Fluid typography, CSS Grid, and modern layout handling optimized for desktop, tablet, and mobile viewports.
* **Dark & Light Mode:** Seamless theme toggling with `localStorage` persistence and smooth CSS transitions across all elements.
* **Dynamic Hero Carousel:** An automatic text carousel with a dot selector that changes the hero titles with smooth fade transitions. It respects `prefers-reduced-motion`, pauses auto-advance on hover/focus, and pauses when the browser tab is hidden (`visibilitychange`).
* **Scroll Reveals & Progressive Text:** Native `IntersectionObserver` reveals and a scroll-driven character-by-character highlight. Both respect `prefers-reduced-motion`.
* **Interactive Retro TV:** A photo-based TV (`assets/tv.png`, with a transparent background) with an HTML5 Canvas screen, fourteen looping video channels sourced from `assets/videos/`, channel dials, independent volume and stereo-balance sliders, and an OSD (On-Screen Display). Playback pauses when the TV is out of the viewport. Sound is enabled by default; if the browser blocks audible autoplay, the video retries muted and sound unlocks on the first interaction with the TV. A synthesized interference effect plays while tuning, including a short minimum cue for fast loads. Only clips that contain an audio track will produce program audio. Reduced-motion preferences disable video playback and automatic channel changes.
* **GSAP Service Card:** The Altrum-style services card uses GSAP for slide transitions when available; it remains navigable without GSAP and uses instant transitions when reduced motion is preferred.
* **Modular Architecture:** Core logic is split into distinct ES6 modules for themes, navigation, scroll animations, the TV canvas and channel controls, TV audio, services, and the hero carousel.
* **Async Loader:** A multi-stage loading screen with 3D logo/text reveals and a typewriter effect. It is an ES6 Module (`export function initLoader`) imported by `main.js`, uses `async/await`, and skips the full animation when reduced motion is preferred.
* **Custom 404 Page:** A dedicated error page that reuses the site's design tokens (fonts, theme toggle, coral accent), featuring a pulsing lightning-bolt logo with coral glow and staggered fade-in content. It only loads `base.css`, `404.css` and the theme module.
* **CSS Splitting:** The stylesheet is split into `base.css` (shared tokens, reset, typography, utilities) and page-specific files (`home.css`, `loader.css` and `404.css`). The 404 page does not load the heavy homepage styles.
* **Accessibility:** Carousel dots use `aria-current`, the theme and sound toggles update their labels dynamically, the retro TV screen has a descriptive label, channel controls are keyboard-accessible, and both volume sliders have descriptive labels. The loader is marked `aria-hidden`.

## Project Structure

```text
├── index.html
├── 404.html              # Custom error page (supports root and GitHub Pages project paths)
├── css/
│   ├── base.css          # Tokens, reset, typography, utilities, reveal, theme transition
│   ├── home.css          # Nav, hero, highlight, about, retro-tv, services, contact, footer
│   ├── components/
│   │   ├── navigation.css
│   │   ├── hero.css
│   │   ├── highlight.css
│   │   ├── about.css
│   │   ├── retro-tv.css
│   │   ├── services.css
│   │   └── contact.css
│   ├── pages/
│   │   └── home-responsive.css
│   ├── loader.css        # Loader screen specific styles
│   └── 404.css           # 404 page specific styles
├── js/
│   ├── main.js            # Entry point (imports loader and orchestrates initialization)
│   ├── loader.js          # Loader sequence (ES6 Module, Async/Await, reduced-motion aware)
│   ├── data/
│   │   └── channels.js          # Retro TV channel names and sources
│   └── modules/
│       ├── theme.js             # Theme toggle logic (+ dynamic aria-label)
│       ├── navigation.js        # Sticky nav and burger menu
│       ├── reveal.js            # Reveal on scroll
│       ├── progressiveText.js   # Scroll-driven character highlight
│       ├── scrollAnimations.js  # Orchestrates reveal + progressiveText
│       ├── retroTv.js           # Video-channel TV, canvas, and channel controls
│       ├── retroTvAudio.js      # TV volume, balance, autoplay, and interference audio
│       ├── channelNavigation.js # Circular channel navigation helper
│       ├── scrollCoordinator.js # Shared throttled scroll callback coordinator
│       ├── services.js          # GSAP Altrum card logic
│       └── heroCarousel.js      # Hero text carousel (reduced-motion + a11y + visibility pause)
├── assets/
│   ├── dog.jpg           # Hero image
│   ├── tv.png            # Photo-based retro TV with transparent background
│   ├── service-1.jpg     # Service card image 1 (used)
│   ├── service-2.jpg     # Service card image 2 (used)
│   ├── service-3.jpg     # Service card image 3 (used)
│   ├── service-1.webp    # Unused image; not a WebP copy of service-1.jpg
│   ├── service-2.webp    # Unused image; not a WebP copy of service-2.jpg
│   ├── service-3.webp    # Unused image; not a WebP copy of service-3.jpg
│   ├── videos/
│   │   ├── basketball-train.mp4
│   │   ├── bear-cave.mp4
│   │   ├── campervan.mp4
│   │   ├── capybara-note.mp4
│   │   ├── air-dj.mp4
│   │   ├── foam.mp4
│   │   ├── mirror-monkey.mp4
│   │   ├── musical-resonance.mp4
│   │   ├── santa-claus.mp4
│   │   ├── shark.mp4
│   │   ├── shopping-bull.mp4
│   │   ├── soccer-leopard.mp4
│   │   └── space.mp4
│   │   └── water-cooking.mp4
│   └── favicon.svg       # Logo and site icon
└── readme.md
```

## Technologies Used

* **HTML5 & CSS3** (Custom CSS Variables/Tokens, Grid, Flexbox)
* **Vanilla JavaScript (ES6+ Modules)**
* **GSAP** (via CDN for the services card transitions)
* **HTML5 Canvas API** (for the interactive retro TV)
* **Web Audio API** (for stereo balance and synthesized tuning interference)

## Architecture & Performance Notes

* **Initialization Strategy (`main.js`):** The application initialization is split into two phases. `initImmediateUI()` runs on `DOMContentLoaded` for immediate interactivity (menus, theme, canvas, loader). `initDeferredAssets()` runs on `window.load` to initialize the services card after its external GSAP dependency has loaded.
* **CSS split:** `base.css` (shared tokens/reset/typography) is loaded on every page. `home.css` only on index, `404.css` only on 404. The 404 page also loads `404.css` and the shared theme module, but skips GSAP, the loader, and the retro TV.
* **Image Delivery:** Service slides currently use JPEGs. WebP files with matching names are present but are unrelated images and are not referenced by the page. The hero currently has one 800w JPEG candidate; add actual size variants before expanding its `srcset`.
* **Reduced motion:** Loader, hero carousel, progressive text, reveal, the services card and 404 animations respect `prefers-reduced-motion`.
* **Accessibility:** Carousel dots use `aria-current`, the theme toggle updates its `aria-label`, the retro TV screen has a descriptive label and channel controls are keyboard-accessible, and the loader is `aria-hidden`.
* **Asynchronous Loader (ES6 Module):** `loader.js` uses Promises and `async/await` instead of nested `setTimeout` callbacks, and is imported directly into `main.js`, making the animation sequence easier to read and modify while keeping the global scope clean.
* **404 Page Isolation:** `404.html` only loads `base.css` + `404.css` + `theme.js`. It intentionally skips GSAP, the loader, and the retro TV so the error page renders instantly and stays self-contained.
* **404 Base Path:** `404.html` selects `/ezequiel-managment-v2/` when served from this GitHub Pages project path and `/` when served from a custom domain root. Asset and navigation links use this base automatically.
* **Scroll Animation Split:** `scrollAnimations.js` is an orchestrator that delegates to `reveal.js` (IntersectionObserver-based reveal) and `progressiveText.js` (scroll-driven character highlight). Each concern lives in its own module.
* **Retro TV Performance:** The TV defers channel loading, audio-context creation, and static-noise generation until it enters the viewport. Playback and rendering pause when it leaves the viewport. When reduced motion is preferred, video playback and automatic channel changes are disabled. The browser also throttles `requestAnimationFrame` when the tab is hidden.
* **Services Card:** The service slides are controlled by GSAP timelines and use image/text reveal masks. Prev/next buttons and dot controls update the current slide and edition label.

## Getting Started

**IMPORTANT:** Because this project uses native ES6 JavaScript modules (`type="module"`), opening `index.html` directly via the `file://` protocol will result in a CORS policy error. You must run this project through a local development server.

### How to run it locally:

1. Clone the repository:
   ```bash
   git clone https://github.com/ezgilabert/ezequiel-managment-v2.git
   ```
2. Navigate to the project folder.
3. Start a local server. You can use any of the following methods:
   * **VS Code (Recommended):** Install the Live Server extension, right-click on `index.html`, and select "Open with Live Server".
   * **Python:** Run `python -m http.server 8000` in your terminal and open `http://localhost:8000`.
   * **Node.js:** Run `npx serve` in your terminal and open the provided local URL.

## Tests

Run `npm test` to check channel navigation and the retro TV's volume, balance, autoplay fallback, and loading-interference behavior.

## Customization Notes

* **Theme Colors:** The entire color palette is controlled via CSS variables at the top of `css/base.css` under the `:root` and `[data-theme="dark"]` selectors.
* **Hero Content:** The carousel phrases can be edited directly in the `titles` array inside `js/modules/heroCarousel.js`.
* **Language Standard:** The website visible text is in Spanish, while the code structure, comments, and variables are in English.
* **Images:** All local images are placed in the `assets/` folder. Service slides use `.jpg` images. The similarly named `.webp` files are different images, not optimized copies. The hero currently uses `dog.jpg`; responsive hero variants can be added later with matching `srcset` entries.
* **404 Route & Base Path:** The 404 page chooses its base path from the current URL: the repository path `/ezequiel-managment-v2/` on GitHub Pages, or `/` on the custom domain.

## Deploying the 404

Most static hosts (Netlify, Vercel, GitHub Pages, Cloudflare Pages) automatically serve a file named `404.html` from the project root for unmatched routes. No extra configuration is needed if the file is placed at the root of the published directory.

The 404 page automatically handles this repository's GitHub Pages path and a custom-domain root.