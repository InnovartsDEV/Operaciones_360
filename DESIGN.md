---
name: Bioger 360 — Canopy
description: Operate-mode admin panel for Bioger 360, zinc neutrals with a single green accent
colors:
  charcoal: "oklch(0.21 0.006 285.885)"
  bg-light: "oklch(0.985 0 0)"
  card-white: "oklch(1 0 0)"
  border: "oklch(0.92 0.004 286.32)"
  muted-surface: "oklch(0.967 0.001 286.375)"
  muted-text: "oklch(0.442 0.017 285.786)"
  canopy-green: "oklch(0.379 0.115 145.14)"
  canopy-green-dark: "oklch(0.66 0.199 145.833)"
  canopy-moss: "oklch(0.505 0.156 144.808)"
  canopy-moss-dark: "oklch(0.723 0.192 149.579)"
  canopy-cream: "oklch(0.98 0.016 145.14)"
  destructive: "oklch(0.577 0.245 27.325)"
  bg-dark: "oklch(0.141 0.005 285.823)"
  card-dark: "oklch(0.21 0.006 285.885)"
typography:
  headline:
    fontFamily: "Geist Variable, ui-sans-serif, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.3
  title:
    fontFamily: "Geist Variable, ui-sans-serif, sans-serif"
    fontSize: "1rem"
    fontWeight: 500
    lineHeight: 1.4
  body:
    fontFamily: "Geist Variable, ui-sans-serif, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Geist Variable, ui-sans-serif, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 500
    lineHeight: 1.3
rounded:
  sm: "0.375rem"
  md: "0.5rem"
  lg: "0.625rem"
  xl: "0.875rem"
components:
  button-primary:
    backgroundColor: "{colors.canopy-green}"
    textColor: "#ffffff"
    rounded: "{rounded.lg}"
    padding: "0.375rem 0.625rem"
  button-primary-hover:
    backgroundColor: "{colors.canopy-green}"
  badge-active:
    backgroundColor: "{colors.canopy-green}"
    textColor: "#ffffff"
    rounded: "9999px"
---

# Design System: Bioger 360 — Canopy

## Overview

**Creative North Star: "The Foreman's Clipboard"**

Bioger 360 is a back-office panel, not a marketing surface — an admin
configuring an organization's parameters and reviewing its members trusts it
the way a foreman trusts a clipboard: unglamorous, always legible, never in
the way of the task. The system commits to Operate-mode restraint: a single
neutral (zinc) family carries every surface, and exactly one accent — Canopy
green, drawn from the Bioger tree mark — is spent on primary actions and
active-state indicators. Amber is held in reserve for a warning/pending
semantic, never used decoratively. Rejected explicitly: gradient text,
glassmorphism, card-of-icon-heading-text page scaffolds, and any second
"brand" color competing with green for attention.

**Key Characteristics:**
- One neutral family (zinc) for every background, border, and body-text role.
- One accent (green) spent only on primary actions, current selection, and
  active-state badges.
- Sidebar + breadcrumb navigation, the standard Operate-mode shell — not
  reinvented.
- Single sans family (Geist Variable) for headings, labels, body, and data.

## Colors

Restrained strategy: neutrals dominate every screen; the accent is rare
enough that its rarity is the point.

### Primary
- **Canopy Green** (`oklch(0.379 0.115 145.14)` / `#055114`, light / `oklch(0.66 0.199 145.833)`, dark): primary buttons, the active nav item, active-state badges (2FA enabled, active org, active area/parameter). Never used for large fills or backgrounds — only controls and small indicators.

### Secondary
- **Canopy Moss** (`oklch(0.505 0.156 144.808)`, light / `oklch(0.723 0.192 149.579)`, dark): reserved for a warning/pending semantic role. Not used decoratively or interchangeably with the primary green.

### Neutral
- **Charcoal** (`oklch(0.21 0.006 285.885)`, `#18181b`): body text, dark-mode surfaces, and the foreground color on the dark-mode accent surfaces (see Named Rule below).
- **Bg Light** (`oklch(0.985 0 0)`, `#fafafa`): page background, light mode.
- **Card White** (`oklch(1 0 0)`): card/popover surfaces, light mode — one step brighter than the page background so panels read as raised without a shadow.
- **Border** (`oklch(0.92 0.004 286.32)`, `#e4e4e7`): all borders, inputs, table dividers.
- **Muted Surface / Muted Text** (`oklch(0.967 0.001 286.375)` / `oklch(0.442 0.017 285.786)`): secondary panels (sidebar, code blocks) and de-emphasized text (timestamps, descriptions, empty states). Muted text is charcoal itself desaturated and lightened, not an unrelated gray.

### Named Rules
**The Mode-Aware Foreground Rule.** Canopy Green is dark in light mode (`#055114`, WCAG luminance close to charcoal) and brightened in dark mode (`#10b03a`-ish) for visibility against a near-black background — but because the *light-mode* accent is itself dark, the foreground flips per mode instead of staying constant. Measured, not assumed: charcoal on light-mode green is 1.85:1 (fails); white on light-mode green is 9.57:1 (passes). White on dark-mode green is 2.88:1 (fails); charcoal on dark-mode green is 6.15:1 (passes). So: **white text on the light-mode accent, charcoal text on the dark-mode accent** — the opposite pairing per theme, not a single fixed foreground. The secondary/moss surfaces follow the same flip (charcoal passes on dark-mode moss at 7.78:1; light-mode moss uses white at 5.50:1).

## Typography

**Body/Display Font:** Geist Variable (with `ui-sans-serif, sans-serif` fallback)

**Character:** One family for the entire interface — no separate display face. A page title and a table cell differ by size and weight, never by typeface, per Operate mode's "the tool should disappear into the task."

### Hierarchy
- **Headline** (600, 1.5rem / 24px, 1.3): page titles ("Áreas", "Parámetros").
- **Title** (500, 1rem / 16px, 1.4): card headers, dialog titles.
- **Body** (400, 0.875rem / 14px, 1.5): table cells, form values, paragraph copy. Fixed rem scale — no fluid clamp; this is a desktop admin tool viewed at consistent DPI.
- **Label** (500, 0.8125rem / 13px, 1.3): form labels, badges, breadcrumb text.

## Layout

Sidebar (collapsible to icon rail) + header with breadcrumb — the standard Operate-mode shell (`AppLayout`). Every authenticated page after login lives inside it; only the four pre-session auth screens (login, register, verify-email, verify-2fa) use a different shell (`AuthLayout`): a split screen — left half a Canopy-green gradient panel with the product logo and version footer (desktop only, footer text in white — the gradient is dark, see Named Rule above), right half the form on `bg-background` over a subtle particle field (see Particles below). Main content area uses a `p-4 md:p-6` padding rhythm and a single-column flow; tables don't attempt a dashboard grid — this product's density comes from table rows, not from packing multiple panels per screen.

## Elevation & Depth

Flat by default with tonal layering, not shadows. Cards separate from the page via a 1px border/ring plus a one-step-lighter background (white card on `bg-light` page in light mode; `zinc-900` card on `zinc-950` page in dark mode) rather than a drop shadow. The sidebar is a second tonal layer (`zinc-100` in light mode) distinguishing navigation chrome from content without a shadow either.

### Named Rules
**The No-Shadow Rule.** Depth comes from a border + a one-step background shift, never `box-shadow`. Keeps every surface legible under any ambient light without tuning shadow opacity per theme.

## Shapes

Rounded corners throughout, no sharp rectangles and no fully-pill shapes except badges/pills that are already circular by convention (badges, the collapse-rail avatar). Radius scale: `sm` 6px (checkboxes, small controls), `md` 8px (inputs, buttons), `lg` 10px (cards, dialogs, the default), `xl` 14px (large modals). Borders are always 1px, solid, `border` token — never a colored `border-left`/`border-right` accent bar on cards or list rows.

## Components

### Buttons
- **Shape:** `rounded-lg` (10px, the default radius).
- **Primary:** Canopy Green background, white text in light mode / charcoal text in dark mode (see Named Rule), `h-8` default height, `px-2.5` padding.
- **Hover / Focus:** primary hovers to `primary/80` opacity; focus shows a 3px ring at `ring/50` plus a border-color shift. All transitions ~150ms.
- **Secondary / Outline / Ghost / Destructive:** outline uses the border token with a muted hover fill; ghost is transparent until hover; destructive uses a low-opacity red fill with red text, not a solid red button — reserved for actions behind an `AlertDialog` confirm.

### Cards / Containers
- **Corner Style:** `rounded-xl` (14px).
- **Background:** white (light) / `zinc-900` (dark) — one step off the page background.
- **Shadow Strategy:** none; see Elevation & Depth. Depth is a 1px `ring-foreground/10` only.
- **Internal Padding:** `1rem` (`--card-spacing`), `0.75rem` in the `sm` card size.

### Inputs / Fields
- **Style:** 1px border token, transparent background, `rounded-lg`, `h-8` (matches button height so form rows align).
- **Focus:** border shifts to `ring` color plus a 3px `ring/50` halo — no glow, no color change beyond that ring.
- **Error:** `aria-invalid` drives a red border and red ring automatically; form-level errors surface above the form in a destructive `Alert`, not inline-only.

### Navigation (Sidebar)
- Icon + label per item, `zinc-100` sidebar background against a `zinc-50` page in light mode. Active item gets a `zinc-200` fill and full-opacity text; inactive items are full-opacity text with no fill until hover. Collapses to a 3rem icon-only rail with tooltips on hover; the org name and user identity blocks hide in that state rather than truncating illegibly.

### Breadcrumb
- Every authenticated page carries one in the header, generated per-page as a small manual array (`Inicio → <section>`, with a third segment for an open create/edit form). Plain text links, `text-sm`, muted except the current (final) segment which is full-opacity and non-interactive.

### Badges
- Pill-shaped (`rounded-full`). `default` variant (Canopy Green, foreground per the Mode-Aware Rule) marks the positive/active state (2FA on, active org, active record). `outline` marks the neutral/off state. `secondary` (moss) is reserved for the "Sistema"/built-in distinction on parameter types and roles — a genuinely different semantic from active/inactive, not a color swap for variety.

### Dialogs (create/edit modals)
- Create/edit forms for every CRUD resource (areas, parameters, parameter-types, roles, organizations) live in a shadcn `Dialog`, not inline on the page. The form component keeps its own state and mutation (see `components/forms/`) and renders `DialogHeader`/`DialogTitle`/`DialogDescription` plus a ghost-cancel/primary-submit footer; the route owns `<Dialog open>` and `<DialogContent>` with a width suited to the form (`sm:max-w-lg` simple, `sm:max-w-2xl/3xl` + `max-h-[85vh] overflow-y-auto` for attribute/permission grids).
- Enter/exit animation comes from the generated component (tw-animate-css fade + zoom, ~100ms) — no motion wrappers inside dialogs.
- Destructive confirms stay in `AlertDialog` — unchanged.

### Motion
- Library: `motion` (`motion/react`). Shared variants live in `apps/web/src/lib/motion.ts` — one source for durations/easings, don't invent per-page tweens.
- Budget: controls ~150ms (unchanged), element entrances 200ms ease-out (`fadeUp`), cross-route fade 180ms (`pageFade` on `AppLayout`'s `motion.main` keyed by pathname), table-row stagger 30ms/row (`rowStagger` + `MotionTableBody`/`MotionTableRow`), auth-screen content stagger 60ms.
- Animations are mount-only and never retrigger on form keystrokes or query refetches (audit-log re-staggers only on page/filter change, keyed tbody).

### Particles
- `ParticleBackground` (`@tsparticles/react` + slim bundle) renders the linked-dot field only behind the auth shell's form panel, Canopy green `#055114`, non-interactive, `pointer-events-none`. Never on authenticated pages — Operate mode stays calm.
- Honors `prefers-reduced-motion` by not rendering at all.

## Do's and Don'ts

### Do:
- **Do** use white text on the light-mode green/moss surfaces and charcoal text on the dark-mode green/moss surfaces — see the Mode-Aware Foreground Rule; don't hardcode one foreground for both themes.
- **Do** confirm destructive actions (delete area/parameter/parameter-type) through an `AlertDialog`, never an inline unconfirmed button.
- **Do** give every authenticated page a breadcrumb rooted at "Inicio" (`/organizations`), even single-segment ones.
- **Do** run create/edit forms inside a `Dialog` modal (see Dialogs below) so the table stays visible and undisturbed behind the overlay; keep deletes behind an `AlertDialog`.

### Don't:
- **Don't** introduce a second accent color. Moss is a semantic (warning/pending/system), not a decorative alternate to the primary green.
- **Don't** swap the light/dark foreground pairing — charcoal on light-mode green, or white on dark-mode green, both fail WCAG AA. See the Mode-Aware Foreground Rule.
- **Don't** add drop shadows to cards, dropdowns, or popovers. Depth is tonal + border only.
- **Don't** reach for a colored `border-left` accent bar or a same-size icon+heading+text card grid as page scaffolding — neither fits this product's task-first, table-and-form density.
- **Don't** stack modals (a `Dialog` on top of another `Dialog`) or open a modal from inside a modal — one overlay layer at a time.
