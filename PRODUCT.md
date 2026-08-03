# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Admins and members of an organization using operations360's AuthModule as the
control panel for their account and their org's configuration. Two working
modes recur:

- **Any authenticated member**: manages their own account security (password,
  2FA enrollment/disable) and switches between organizations they belong to.
- **Org admins**: additionally configure the organization's structure —
  areas, parameter types, and parameters — and review (read-only, from this
  UI) who belongs to the org and what roles exist.

## Product Purpose

AuthModule is the authentication and organization-administration surface for
operations360. It exists so an organization can onboard, secure its members'
accounts (email/password auth with mandatory email verification, optional
TOTP 2FA with backup codes), and model its own operational structure —
organizations, areas, and typed parameters with custom attribute schemas —
without a developer touching the database directly. Success is an admin
completing account security setup and organization configuration entirely
through this panel.

## Positioning

Not a general-purpose auth-as-a-service dashboard: the parameter/parameter-type
system is a schema-driven configuration layer specific to this operations360
deployment (each parameter type declares its own attribute definitions —
STRING/NUMBER/BOOLEAN/DATE/SELECT — that parameters of that type must satisfy),
built directly on better-auth's organization plugin rather than a bespoke
multi-tenancy layer.

## Operating Context

Internal/back-office tool, used at a desk, one org's admin configuring that
org's data before operational use elsewhere in operations360. Sessions are
org-scoped: most screens require both a logged-in session and an active
organization (`requireActiveOrganization` guard), and switching the active
org changes what areas/parameters/members/roles resolve to.

## Capabilities and Constraints

- Auth: email/password sign-up with mandatory email verification, sign-in,
  password reset (all via better-auth, `apps/api`), TOTP 2FA with QR
  enrollment and one-time backup codes, trusted-device support.
- Organizations: create, list, switch active org (better-auth organization
  plugin, client-driven — no server-side org CRUD in this app's own API).
- Areas, Parameter Types, Parameters: full CRUD against `apps/api`'s own
  REST endpoints, scoped to the active organization.
- Members, Roles: read-only in this UI by design — member invite/role
  management and custom-role CRUD happen through better-auth's organization
  API directly, not through a form in this app.
- Undecided / out of scope for this pass: bulk operations, audit log UI,
  org-level settings beyond name/slug.

## Brand Commitments

Palette named "Blaze": charcoal/neutral base with a single orange accent
and amber reserved for a warning/pending semantic role — not decorative.
No existing logo or wordmark beyond the plain "AuthModule" name used in the
app shell.

## Evidence on Hand

No user research, testimonials, or usage data on hand. Screens and flows
described above are derived directly from the implemented routes and API
endpoints in this repository (`apps/web/src/routes`, `apps/api/src/modules`).

## Product Principles

1. **Org-scoped by default.** Nothing outside auth/org-switching assumes a
   global (cross-org) view; every data screen resolves against the active
   organization.
2. **This UI is not the source of truth for identity operations better-auth
   already owns.** Member management and role CRUD stay read-only here
   rather than duplicating better-auth's own organization API surface.
3. **Configuration over hardcoding.** Parameter types make the org's data
   model extensible without a deploy; the UI's job is to make defining and
   using that schema safe (validated attribute types, confirm-before-delete).
4. **Internal tool, not a marketing surface.** Prioritize density, standard
   affordances, and speed of task completion over expressive visual design.

## Accessibility & Inclusion

No product-specific requirement established beyond the standard WCAG AA
contrast bar the design system enforces (see DESIGN.md).
