# UI / UX & accessibility (SDLC-oriented)

This app is a **single-product shell** (header, nav, main, footer). Conventions below keep behavior testable and usable for WCAG-oriented reviews.

## Landmarks & keyboard

- **Skip link** — First tab stop moves focus to `#main-content` (implementation: `DashboardLayoutComponent.skipToMain()`).
- **`<main>`** — `#main-content` has `tabindex="-1"` so programmatic focus is visible via `:focus-visible` ring.
- **`<footer role="contentinfo">`** — Distinguishes footer from main.
- **Nav** — `aria-label="Main navigation"`; active route sets **`aria-current="page"`** via `ariaCurrentWhenActive="page"` on each link.

## Routing & titles

- **Hash strategy** may be used when packaged for desktop (`#/instructions`). Page title tracks the active section: `{Page} · Affordable Waitlist ETL`.
- **Active link matching** uses **exact path** (`IsActiveMatchOptions`) so only one tab is “current”.

## Styling

- Global tokens and components live in `src/styles.scss` (cards, buttons, tables, reduced-motion media query).
- Layout chrome lives in `src/app/layout/dashboard-layout/dashboard-layout.component.scss`.

## Future-friendly tests

- Prefer **role** / **accessible name** in e2e tests (e.g. “Primary content”, “Main navigation”) over brittle CSS selectors.
