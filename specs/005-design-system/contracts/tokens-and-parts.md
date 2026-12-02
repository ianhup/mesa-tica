# Contract: Tokens and Shared Parts

The interface every page's HTML, JavaScript and CSS uses. Pages build parts as plain elements
with these classes and attributes; `parts.css` gives them their look. Text in the parts always
goes in with `textContent` (004 FR-M4-12).

## Tokens

`public/css/tokens.css`, one `:root` block. Values may change if `d1-tokens.test.js` still passes.

Iteration 2 (2026-12-01, research R14) changed the values of `--text-lg`, `--text-xl`,
`--text-2xl`, `--band-height` and `--card-min`. No token was added, renamed or removed.

### Color

| Token | Value | Use |
|---|---|---|
| `--color-page` | `#FBF4E6` | cream page background |
| `--color-surface` | `#FFFDF8` | cards, panels, fields, dialogs |
| `--color-text` | `#2B2118` | body text |
| `--color-muted` | `#5E5145` | secondary text, freshness line, off reasons, Collected |
| `--color-border` | `#8A7B6B` | field and card borders |
| `--color-primary` | `#1F5C3A` | primary buttons, the header fill, success, Ready |
| `--color-primary-hover` | `#184A2F` | |
| `--color-primary-pressed` | `#123A24` | |
| `--color-on-primary` | `#FFFDF8` | text on primary and danger; the Mesa Tica name, staff links and focus ring on the green header |
| `--color-highlight` | `#B4492D` | prices, badge, picked filter fill, current step |
| `--color-on-highlight` | `#FFFDF8` | |
| `--color-danger` | `#A32020` | danger buttons |
| `--color-danger-hover` | `#861A1A` | |
| `--color-info` / `--color-info-bg` | `#2F4F6F` / `#E9EEF3` | |
| `--color-success` / `--color-success-bg` | `var(--color-primary)` / `#E4EFE6` | |
| `--color-warning` / `--color-warning-bg` | `#7A5200` / `#FAEBCB` | |
| `--color-error` / `--color-error-bg` | `#A32020` / `#F8E4E1` | |
| `--color-focus` | `var(--color-text)` | focus ring (on the green header: `--color-on-primary`) |
| `--color-backdrop` | `color-mix(in srgb, var(--color-text) 40%, transparent)` | behind modal dialogs |
| `--status-received` / `-bg` | info / info-bg | |
| `--status-preparing` / `-bg` | warning / warning-bg | |
| `--status-ready` / `-bg` | success / success-bg | |
| `--status-collected` / `-bg` | muted / surface | |
| `--status-cancelled` / `-bg` | error / error-bg | |

### Text

| Token | Value |
|---|---|
| `--font-body` | `system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif` |
| `--text-sm` | `0.875rem` (freshness line, counts, hints) |
| `--text-md` | `1rem` (body) |
| `--text-lg` | `1.25rem` (dish prices on menu cards, staff card lines) |
| `--text-xl` | `1.5rem` (dish names on menu cards, section headings, totals, staff order numbers) |
| `--text-2xl` | `2rem` (page headings, Mesa Tica name) |
| `--text-3xl` | `2.5rem` (tracking status, Ready order number) |
| `--leading-body` / `--leading-tight` | `1.5` / `1.2` |

### Spacing, shape, layout, motion

| Token | Value |
|---|---|
| `--space-1` … `--space-8` | `0.25rem`, `0.5rem`, `0.75rem`, `1rem`, `1.5rem`, `2rem`, `3rem`, `4rem` |
| `--radius-sm` / `--radius-md` / `--radius-pill` | `0.25rem` / `0.5rem` / `999rem` |
| `--border-thin` / `--border-thick` | `0.0625rem` / `0.1875rem` |
| `--focus-width` / `--focus-offset` | `0.1875rem` / `0.125rem` |
| `--target-min` | `2.75rem` (44 px) |
| `--icon-size` | `1.25em` |
| `--band-height` | `1.5rem` (24 px) |
| `--page-max` | `80rem` (1280 px) |
| `--read-max` | `40rem` |
| `--cart-width` | `22rem` |
| `--panel-width` | `36rem` |
| `--card-min` | `16rem` (three dish cards beside the cart at 1280, research R14) |
| `--signin-width` | `24rem` |
| `--bar-height` | `4.5rem` (phone cart bar, also kept free at the end of the page) |
| `--size-screen` | `100dvh` |
| `--motion-duration` / `--motion-ease` | `150ms` / `ease-out` |

## Rules for every other CSS, HTML and SVG file

- No color: no hex, `rgb()`, `hsl()` or named color. Allowed keywords: `transparent`, `currentColor`, `inherit`, `none`, and the system colors in `@media (forced-colors: active)`.
- No length with a unit (`px`, `rem`, `em`, `vh`, `dvh`, `vw`, `ch`, `pt`) except `0`. `%` and unitless numbers are allowed. The one exception is `@media (width < 60em)`.
- No `font-family` except `var(--font-body)`, no `@font-face`, no `text-overflow`, no `line-clamp`, no `infinite` or `alternate` in an animation.
- No `style` attribute and no `<style>` element (the CSP blocks them anyway).
- SVG files have shapes only: no `fill`, `stroke`, `style` or `class`.

## Base (in `parts.css`)

`html` sets `font-family`, `font-size: 100%`, `line-height`, `color`, `background: var(--color-page)`
and `scroll-padding-bottom` (the cart bar, phone only). `:focus-visible` draws
`outline: var(--focus-width) solid var(--color-focus); outline-offset: var(--focus-offset)` on every
control (FR-D2-20). `.vh` hides text visually and keeps it for screen readers.

## Icons

`public/img/icons/`, one shape each, shown with `mask-image` on `::before` in the current text
color (research R4). Names: `received`, `preparing`, `ready`, `collected`, `cancelled` (one per
status, each a different shape: tray, pot, bell, bag, crossed circle), `check`, `current` (filled
dot in a ring), `todo` (empty ring), `info`, `warning` (triangle), `error` (octagon). Icons are
decoration next to their word, so they have no text of their own.

## Header and band

```html
<header class="site-header">
  <a class="brand" href="/">Mesa Tica</a>
  <!-- staff pages: -->
  <nav class="staff-nav" aria-label="Staff">
    <a href="/staff" aria-current="page">Board</a> <a href="/staff/menu">Menu</a>
    <button class="btn btn-secondary">Problems <span class="badge">2</span></button>
    <button class="btn btn-secondary">Sign out</button>
  </nav>
</header>
```

The header is filled with deep green above the band: `background: linear-gradient(var(--color-primary),
var(--color-primary)) top / 100% calc(100% - var(--band-height)) no-repeat`, so the band's strip
keeps the cream page behind it (FR-D1-15). Its padding is `--space-5` on top and `--band-height`
plus `--space-4` at the bottom. `.brand` is `--text-2xl`, bold, `--color-on-primary` (FR-D1-16).
`.staff-nav a` is `--color-on-primary`; the nav's buttons stay `btn-secondary` on their own
surface fill. Inside `.site-header`, `:focus-visible` uses `outline-color: var(--color-on-primary)`,
same width, style and offset (FR-D2-20). `::before` and `::after` are the band: `content: ""`, absolute along the
bottom edge, full width, `--band-height` tall, `mask: url(/img/oxcart-band.svg) 0 0 / auto 200% repeat-x`,
green on `::before` (top half) and terracotta on `::after` (`mask-position: 0 100%`, bottom half).
No transition or animation.

## Parts

| Part | Markup | Looks |
|---|---|---|
| Button | `<button class="btn btn-primary">`, `btn-secondary`, `btn-danger`; a busy-able button holds `<span class="idle">Save</span><span class="busy">Saving…</span>` | Primary: green fill, light text. Secondary: surface, thin border in text color. Danger: red fill, light text. All at least `--target-min` tall, `--radius-md`. Hover and pressed darken the fill (secondary gets a pale fill); pressed scales to 0.98. Off (`disabled`): surface fill, dashed muted border, muted text, no hover. Busy (`data-busy`): the busy text shows in the same box (research R5). |
| Off reason | `<p class="off-reason" id="…">Your cart is empty</p>`, linked from the control's `aria-describedby` | muted, `--text-sm`, right under or next to the control |
| Text field, number field, date field | `<div class="field"><label for>…</label><input …><p class="count">12 / 200</p><p class="field-error" id>…</p></div>` | Label above, bold. Input surface, thin border, `--target-min` tall. `[aria-invalid="true"]`: thick border in error color. `.field-error`: error color, error icon, under the field. |
| Text area with a count | same, with `<textarea>` | count `--text-sm` muted, under the field, `aria-describedby` |
| Checkbox, Yes or No | `<label class="choice"><input type="checkbox"> vegan</label>`; Yes or No is a `<fieldset>` with a `<legend>` and two `.choice` radios | the whole label is the target, at least `--target-min` |
| Card | `<article class="card">` or `<section class="card">` | surface, thin border, `--radius-md`, `--space-4` padding. Cards next to each other are `--space-5` apart (FR-D1-17). |
| Dish photo frame | `<div class="dish-photo"><img src="/photos/{id}" alt="{dish name}" width="1200" height="900" loading="lazy" decoding="async"></div>`, or with `<span class="dish-photo-placeholder" aria-hidden="true"></span>` in place of the `img` (001 R20) | `aspect-ratio: 4 / 3`, full width of its box, `--color-page` background, `--radius-md`; the `img` fills it with `object-fit: cover`; the placeholder is the `dish` icon in `--color-muted`, centred. Same part on the menu card and in the menu admin photo field (FR-D2-23); the photo field never shows the placeholder, and a dish with no photo has "No photo" there with no frame. On a menu card: `article.card.dish` has no padding, the frame is its first child with only the top corners rounded, and the rest is in `<div class="dish-body">` with `--space-4` padding (FR-D3-21). Nothing is ever placed over it (FR-D3-22). No fade when the photo arrives. |
| Message | `<div class="msg" data-kind="info|success|warning|error">` with `<p>`, and `<ul>` for a list of changes | pale background of its kind, thick left border and icon in its kind color, text in text color. Info uses `info`, success `check`, warning `warning`, error `error`. Appears with one fade. |
| Status label | `<span class="status" data-status="Ready">Ready</span>`; `status status-lg` on the tracking page | pill, thin border and text in the status color, pale status background, status icon before the word. Same element on the staff board, the opened order, the menu confirmation and the tracking page. |
| Steps | `<ol class="steps"><li data-step="done|current|todo" aria-current="step"?><span class="vh">Step 2 of 4: Preparing, current step</span><span aria-hidden="true">Preparing</span></li>…</ol>` | flex row that wraps; done: `check` icon in green; current: `current` icon and bold word in terracotta, thick underline; to come: `todo` icon, muted |
| Dish label | `<span class="dish-label" data-kind="sold-out|low|on-sale|ended|marked">Only 3 left</span>` | square-ish (`--radius-sm`), thick left border; sold out and ended in muted, low in warning, on sale in success |
| Tag | `<span class="tag">vegan</span>` | pill, surface, thin muted border, text color, no icon |
| Tag filter | `<button class="filter" aria-pressed="false|true">vegan</button>` | like a tag but `--target-min` tall; pressed: terracotta fill, light text, `check` icon |
| "Contains nuts" warning | `<span class="nuts">Contains nuts</span>` | `--radius-sm`, warning background, thick warning border all round, `warning` icon, bold. Never a pill, never a button. |
| Price | `<span class="price">₡4,500</span>`, `price price-total`, `price price-dish` | terracotta, tabular numbers; total is `--text-xl` and bold; on a menu card `price-dish` is `--text-lg` and bold (FR-D2-24) |
| Badge | `<span class="badge">2</span>` (text says the number; the button's name gives the meaning) | terracotta pill, light text, bold |
| Freshness line | `<p class="fresh">Last update 11:30</p>` | muted, `--text-sm`, at the top right of the content on desktop and under the heading on a phone |
| Loading block | `<div class="block" data-kind="loading" role="status">Loading your order…</div>` | card, dashed border, muted text centred, in the place of the content; no spinner |
| Empty block | `<div class="block" data-kind="empty"><p>No dishes match</p><button class="btn btn-secondary">Clear search and tags</button></div>` | card, dashed border, text centred, the action under it |
| Error block | `<div class="block" data-kind="error" role="alert"><p>The menu could not load</p><button class="btn btn-primary">Try again</button></div>` | card, thick error border, `error` icon, text and action |
| Confirm dialog | `<dialog class="confirm"><form method="dialog"><h2>Mark #3 collected?</h2><div class="actions"><button class="btn btn-secondary" value="safe" autofocus>Go back</button><button class="btn btn-primary" value="confirm">Confirm</button></div></form></dialog>` | surface card in the middle, backdrop `--color-backdrop`, safe choice first; buttons stack under 60em. Behavior: research R6. |
| Panel | `<dialog class="panel" aria-labelledby>` with a header holding the heading and `Back to board` or `Close` | at 1280 a full-height panel on the right, `--panel-width`; under 60em full screen |
| Quoted reason | `<blockquote class="reason">` | thick left border in muted, italic off, same on the opened order and the tracking page |

## Forced colors and reduced motion

`@media (forced-colors: active)`: icons get `forced-color-adjust: none; background-color: CanvasText`;
status labels, tags, the warning, messages, dish labels and badges keep their borders (borders
show in forced colors); the picked filter gets `border-color: Highlight`; `.site-header` gets
`background-image: none`, so the name, links and focus ring use the system colors on the system
background. Reduced motion is the
one rule at the end of `parts.css` in research R7.
