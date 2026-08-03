---
name: AuthModule — Blaze
description: Operate-mode admin panel for operations360, zinc neutrals with a single orange accent
colors:
  charcoal: "oklch(0.21 0.006 285.885)"
  bg-light: "oklch(0.985 0 0)"
  card-white: "oklch(1 0 0)"
  border: "oklch(0.92 0.004 286.32)"
  muted-surface: "oklch(0.967 0.001 286.375)"
  muted-text: "oklch(0.442 0.017 285.786)"
  blaze-orange: "oklch(0.705 0.213 47.604)"
  blaze-orange-dark: "oklch(0.75 0.183 55.934)"
  blaze-amber: "oklch(0.769 0.188 70.08)"
  blaze-amber-dark: "oklch(0.828 0.189 84.429)"
  blaze-cream: "oklch(0.98 0.016 73.684)"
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
    backgroundColor: "{colors.blaze-orange}"
    textColor: "{colors.charcoal}"
    rounded: "{rounded.lg}"
    padding: "0.375rem 0.625rem"
  button-primary-hover:
    backgroundColor: "{colors.blaze-orange}"
  badge-active:
    backgroundColor: "{colors.blaze-orange}"
    textColor: "{colors.charcoal}"
    rounded: "9999px"
---

# Design System: AuthModule — Blaze

## Overview

**Creative North Star: "The Foreman's Clipboard"**

AuthModule is a back-office panel, not a marketing surface — an admin
configuring an organization's parameters and reviewing its members trusts it
the way a foreman trusts a clipboard: unglamorous, always legible, never in
the way of the task. The system commits to Operate-mode restraint: a single
neutral (zinc) family carries every surface, and exactly one accent — Blaze
orange — is spent on primary actions and active-state indicators. Amber is
held in reserve for a warning/pending semantic, never used decoratively.
Rejected explicitly: gradient text, glassmorphism, card-of-icon-heading-text
page scaffolds, and any second "brand" color competing with orange for
attention.

**Key Characteristics:**
- One neutral family (zinc) for every background, border, and body-text role.
- One accent (orange) spent only on primary actions, current selection, and
  active-state badges.
- Sidebar + breadcrumb navigation, the standard Operate-mode shell — not
  reinvented.
- Single sans family (Geist Variable) for headings, labels, body, and data.

## Colors

Restrained strategy: neutrals dominate every screen; the accent is rare
enough that its rarity is the point.

### Primary
- **Blaze Orange** (`oklch(0.705 0.213 47.604)`, light / `oklch(0.75 0.183 55.934)`, dark): primary buttons, the active nav item, active-state badges (2FA enabled, active org, active area/parameter). Never used for large fills or backgrounds — only controls and small indicators.

### Secondary
- **Blaze Amber** (`oklch(0.769 0.188 70.08)`, light / `oklch(0.828 0.189 84.429)`, dark): reserved for a warning/pending semantic role. Not used decoratively or interchangeably with orange.

### Neutral
- **Charcoal** (`oklch(0.21 0.006 285.885)`, `#18181b`): body text, dark-mode surfaces, and — critically — the foreground color on every orange/amber surface (see Named Rule below).
- **Bg Light** (`oklch(0.985 0 0)`, `#fafafa`): page background, light mode.
- **Card White** (`oklch(1 0 0)`): card/popover surfaces, light mode — one step brighter than the page background so panels read as raised without a shadow.
- **Border** (`oklch(0.92 0.004 286.32)`, `#e4e4e7`): all borders, inputs, table dividers.
- **Muted Surface / Muted Text** (`oklch(0.967 0.001 286.375)` / `oklch(0.442 0.017 285.786)`): secondary panels (sidebar, code blocks) and de-emphasized text (timestamps, descriptions, empty states). Muted text is charcoal itself desaturated and lightened, not an unrelated gray.

### Named Rules
**The Charcoal-on-Blaze Rule.** Every `*-foreground` token paired with the orange or amber accent is charcoal, never white. Measured, not assumed: white on Blaze Orange is 2.80:1 and on Blaze Amber is 2.15:1 — both fail WCAG AA (4.5:1 minimum for body text). Charcoal on the same surfaces is 7.49:1 and 9.78:1. This holds in dark mode too, since the dark-mode accents are a lighter step of the same hue and only gain contrast headroom.

## Typography

**Body/Display Font:** Geist Variable (with `ui-sans-serif, sans-serif` fallback)

**Character:** One family for the entire interface — no separate display face. A page title and a table cell differ by size and weight, never by typeface, per Operate mode's "the tool should disappear into the task."

### Hierarchy
- **Headline** (600, 1.5rem / 24px, 1.3): page titles ("Áreas", "Parámetros").
- **Title** (500, 1rem / 16px, 1.4): card headers, dialog titles.
- **Body** (400, 0.875rem / 14px, 1.5): table cells, form values, paragraph copy. Fixed rem scale — no fluid clamp; this is a desktop admin tool viewed at consistent DPI.
- **Label** (500, 0.8125rem / 13px, 1.3): form labels, badges, breadcrumb text.

## Layout

Sidebar (collapsible to icon rail) + header with breadcrumb — the standard Operate-mode shell (`AppLayout`). Every authenticated page after login lives inside it; only the four pre-session auth screens (login, register, verify-email, verify-2fa) use a different shell (`AuthLayout`): a split screen — left half a Blaze-orange gradient panel with the product logo and version footer (desktop only), right half the form on `bg-background` over a subtle particle field (see Particles below). Main content area uses a `p-4 md:p-6` padding rhythm and a single-column flow; tables don't attempt a dashboard grid — this product's density comes from table rows, not from packing multiple panels per screen.

## Elevation & Depth

Flat by default with tonal layering, not shadows. Cards separate from the page via a 1px border/ring plus a one-step-lighter background (white card on `bg-light` page in light mode; `zinc-900` card on `zinc-950` page in dark mode) rather than a drop shadow. The sidebar is a second tonal layer (`zinc-100` in light mode) distinguishing navigation chrome from content without a shadow either.

### Named Rules
**The No-Shadow Rule.** Depth comes from a border + a one-step background shift, never `box-shadow`. Keeps every surface legible under any ambient light without tuning shadow opacity per theme.

## Shapes

Rounded corners throughout, no sharp rectangles and no fully-pill shapes except badges/pills that are already circular by convention (badges, the collapse-rail avatar). Radius scale: `sm` 6px (checkboxes, small controls), `md` 8px (inputs, buttons), `lg` 10px (cards, dialogs, the default), `xl` 14px (large modals). Borders are always 1px, solid, `border` token — never a colored `border-left`/`border-right` accent bar on cards or list rows.

## Components

### Buttons
- **Shape:** `rounded-lg` (10px, the default radius).
- **Primary:** Blaze Orange background, charcoal text (see Named Rule), `h-8` default height, `px-2.5` padding.
- **Hover / Focus:** primary hovers to `orange/80` opacity; focus shows a 3px ring at `ring/50` plus a border-color shift. All transitions ~150ms.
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
- Pill-shaped (`rounded-full`). `default` variant (Blaze Orange + charcoal text) marks the positive/active state (2FA on, active org, active record). `outline` marks the neutral/off state. `secondary` (amber) is reserved for the "Sistema"/built-in distinction on parameter types and roles — a genuinely different semantic from active/inactive, not a color swap for variety.

### Dialogs (create/edit modals)
- Create/edit forms for every CRUD resource (areas, parameters, parameter-types, roles, organizations) live in a shadcn `Dialog`, not inline on the page. The form component keeps its own state and mutation (see `components/forms/`) and renders `DialogHeader`/`DialogTitle`/`DialogDescription` plus a ghost-cancel/primary-submit footer; the route owns `<Dialog open>` and `<DialogContent>` with a width suited to the form (`sm:max-w-lg` simple, `sm:max-w-2xl/3xl` + `max-h-[85vh] overflow-y-auto` for attribute/permission grids).
- Enter/exit animation comes from the generated component (tw-animate-css fade + zoom, ~100ms) — no motion wrappers inside dialogs.
- Destructive confirms stay in `AlertDialog` — unchanged.

### Motion
- Library: `motion` (`motion/react`). Shared variants live in `apps/web/src/lib/motion.ts` — one source for durations/easings, don't invent per-page tweens.
- Budget: controls ~150ms (unchanged), element entrances 200ms ease-out (`fadeUp`), cross-route fade 180ms (`pageFade` on `AppLayout`'s `motion.main` keyed by pathname), table-row stagger 30ms/row (`rowStagger` + `MotionTableBody`/`MotionTableRow`), auth-screen content stagger 60ms.
- Animations are mount-only and never retrigger on form keystrokes or query refetches (audit-log re-staggers only on page/filter change, keyed tbody).

### Particles
- `ParticleBackground` (`@tsparticles/react` + slim bundle) renders the linked-dot field only behind the auth shell's form panel, Blaze orange `#f97316`, non-interactive, `pointer-events-none`. Never on authenticated pages — Operate mode stays calm.
- Honors `prefers-reduced-motion` by not rendering at all.

## Do's and Don'ts

### Do:
- **Do** put charcoal text on any orange or amber surface — it's the only combination in this palette that clears WCAG AA.
- **Do** confirm destructive actions (delete area/parameter/parameter-type) through an `AlertDialog`, never an inline unconfirmed button.
- **Do** give every authenticated page a breadcrumb rooted at "Inicio" (`/organizations`), even single-segment ones.
- **Do** run create/edit forms inside a `Dialog` modal (see Dialogs below) so the table stays visible and undisturbed behind the overlay; keep deletes behind an `AlertDialog`.

### Don't:
- **Don't** introduce a second accent color. Amber is a semantic (warning/pending/system), not a decorative alternate to orange.
- **Don't** use white text on orange or amber at any weight or size — verified failing contrast, not a style preference.
- **Don't** add drop shadows to cards, dropdowns, or popovers. Depth is tonal + border only.
- **Don't** reach for a colored `border-left` accent bar or a same-size icon+heading+text card grid as page scaffolding — neither fits this product's task-first, table-and-form density.
- **Don't** stack modals (a `Dialog` on top of another `Dialog`) or open a modal from inside a modal — one overlay layer at a time.
