# Frontend (Web Admin) — Customer Onboarding Stage

A **derived, read-only** onboarding stage per customer, for ops triage ("who's stuck, and where?") and
the per-customer support view. Everything is **computed on each request** from existing data — nothing
is stored, so it is always current and there is nothing to sync.

All endpoints live under `/api/customer/admin/*` and require the **`customers.view`** permission.

Companion docs: `frontend-web-customer-pricing-mode.md` (`pricingMode`),
`frontend-web-customer-multi-bin-sizes.md` (adding bins), `frontend-web-customer-bulk-import.md`.

## The stage ladder

Every customer is in **exactly one** stage. The stages are ordered — a customer climbs them as they
complete onboarding:

| Stage | Meaning | Typical next action (CTA) |
|---|---|---|
| `registered` | Signed up, **email not verified** | Resend verification email |
| `profile_incomplete` | Verified, but **missing business name** (entity types) **or address** | Edit profile |
| `not_priced` | Profile complete, **`per_bin` type with no bins** yet | Add bins (multi-bin doc) |
| `ready_to_order` | Priced, but **no active payment** arrangement | Start subscription / book first pickup |
| `active` | Paying (active subscription **or** a paid/completed PAYG pickup), **no completed pickup yet** | Await / schedule first pickup |
| `onboarded` | Has **at least one completed pickup** | — (done) |

## The steps checklist

The stage is summarised from six boolean steps. The `onboarding.steps` object always contains all six:

| Step | Done when |
|---|---|
| `emailVerified` | The account's email is verified |
| `businessName` | Entity types: a business name is set. **Non-entity types: auto-`true`** |
| `address` | Any of `address` / `placeName` / `location` is set |
| `priced` | `per_bin`: has at least one bin. **`full_truck`: auto-`true`** (tier chosen at booking) |
| `paymentActive` | Active subscription **or** a paid/completed pay-as-you-go pickup |
| `firstPickupCompleted` | Has a pickup with status `completed` |

> **Applicability:** `businessName` only applies to entity types and `priced` only to `per_bin` types.
> For a customer where a step doesn't apply, the backend already returns that step as **`true`** and
> excludes it from `percentComplete` / `missingSteps` — so you can render all six `steps` directly
> (auto-satisfied steps show green). Optionally grey them out using `customerType.requiresEntityName`
> and `customerType.pricingMode` (both already in the response) to signal "not applicable".

## The `onboarding` object

```jsonc
{
  "stage": "ready_to_order",           // one of the 6 ladder values — authoritative, don't recompute
  "percentComplete": 0.6,              // 0–1 (× 100 for a %), 2 dp, over APPLICABLE steps only
  "steps": {                           // all six booleans, always present
    "emailVerified": true,
    "businessName": true,
    "address": true,
    "priced": true,
    "paymentActive": false,
    "firstPickupCompleted": false
  },
  "missingSteps": ["paymentActive", "firstPickupCompleted"]  // applicable steps outstanding, in order
}
```

`missingSteps[0]` is the natural "next action" to surface. `percentComplete` drives a progress bar.

## 1. Stage counts — dashboard tiles

```
GET /api/customer/admin/onboarding/counts
→ 200
```
```jsonc
{
  "registered": 12,
  "profile_incomplete": 5,
  "not_priced": 30,
  "ready_to_order": 8,
  "active": 40,
  "onboarded": 210,
  "total": 305
}
```
- All six stages are **always present** (a stage with nobody is `0`); the six sum to `total`.
- Population = **all customers** (same as an unfiltered list) — it is *not* narrowed by other filters.
- Use for triage tiles/badges; clicking a tile deep-links to the list filtered by that stage (below).

## 2. List — filter by stage / subscription

```
GET /api/customer/admin/list?onboardingStage=<stage>&subscribed=<true|false>
→ 200   (same shape as the normal admin list; each item now includes `onboarding`)
```
- `onboardingStage` — one of the 6 literals; returns only customers currently at that stage.
- `subscribed` — `true` = only customers with an **active** subscription; `false` = only those **without**
  one (the **PAYG upsell** list); omit for both. (`pending` / `past_due` / `cancelled` count as *not* subscribed.)
- Both combine with the existing list filters (`status`, `zoneId`, `customerTypeId`, `search`, pagination…).
- Every returned item carries its `onboarding` object — render a stage badge per row.

**Upsell example:** `?subscribed=false&onboardingStage=ready_to_order` → priced customers ready to be
converted to a subscription.

## 3. Detail — per-customer support view

```
GET /api/customer/admin/:id
→ 200   (the normal admin customer detail, now with `onboarding`)
```
Render the checklist from `onboarding.steps`, the progress bar from `percentComplete`, and the next
action from `missingSteps[0]`, alongside the stage-specific CTA from the ladder table.

> `GET /api/customer/me` (the customer-facing profile) is **unchanged** — it does **not** include
> `onboarding`. This is an admin-only surface.

## 4. Error handling

| Status | Cause | UI |
|---|---|---|
| `401` | Not signed in | Route to login |
| `403` | Lacks `customers.view` | Forbidden |
| `200` | Success | Render counts / list / detail |

## 5. Implementation notes

- **Read-only & live:** computed per request from existing tables — never stale, no cache to bust,
  no write path. Refreshing the counts or a list re-derives everything.
- **Trust `stage`:** it is derived server-side from a single authoritative definition shared by the
  list filter, the counts, and the detail — so the three can never disagree. Don't recompute it client-side.
- **Enum values are exact:** `onboardingStage` must be one of `registered`, `profile_incomplete`,
  `not_priced`, `ready_to_order`, `active`, `onboarded` (an unknown value is a `422`).
- **`percentComplete` is a fraction (0–1), not 0–100.** Multiply by 100 to display a percentage.
- Stage is **independent of `status`**: a suspended/inactive customer still has a (informational) stage.
- No new permission — anything that can already view the customer list can read onboarding.

## 6. Test checklist

- Counts tiles sum to `total`; clicking a tile → list `?onboardingStage=<stage>` shows exactly those customers.
- A freshly admin-created customer (email not verified) → `registered`.
- Entity-type customer with no business name → `profile_incomplete`; `missingSteps` includes `businessName`.
- `per_bin` customer with no bins → `not_priced`; after adding bins → `ready_to_order`.
- `full_truck` customer, complete profile, no bins → `ready_to_order` (skips `not_priced`);
  `steps.priced` is `true` and `priced` is **not** in `missingSteps`.
- `?subscribed=false&onboardingStage=ready_to_order` → the PAYG upsell list (no active-subscription customers).
- After the first completed pickup → `onboarded`; `percentComplete` = 1 and `missingSteps` = `[]`.
- `GET /api/customer/admin/:id` includes `onboarding`; `GET /api/customer/me` does **not**.
