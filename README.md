# TripSplit

Plan multi-stop group trips together, apply fair late-joiner and early-leaver expense rules automatically, and settle up in the mathematical minimum number of UPI transfers.

![Next.js 15.5](https://img.shields.io/badge/Next.js-15.5-black)
![TypeScript 5.8](https://img.shields.io/badge/TypeScript-5.8-3178C6)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Supabase-3ECF8E)
![Vercel](https://img.shields.io/badge/Hosted-Vercel-000000)
![Tests](https://img.shields.io/badge/Tests-29%20passed%20(1%20DB%20skipped)-22c55e)

- **Live demo:** https://trip-split-z9kh.vercel.app/
- **GitHub:** https://github.com/princx0x/TripSplit
- **Demo video:** [TODO: paste demo video link]

---

## 1. Quick Start for Evaluators

> **Try it in 30 seconds at https://trip-split-z9kh.vercel.app/**
> Click **Try the Demo Trip (Rajasthan)** on the home page. **No sign-in is required** — the demo trip opens signed in as **Aman (Admin)** with one-click persona buttons in the navbar to act as Riya, Karan, or Neha.

### Demo Accounts (`DEMO123` · Shared Password: `demo123`)

| Name | Role | Joined | UPI ID | Purpose in Demo |
|---|---|---|---|---|
| **Aman** | Trip Admin | 2026-12-07 (Day 1) | `aman.tripsplit@okaxis` | Full-trip traveler & Admin (paid ₹9,000 hotel) |
| **Riya** | Member | 2026-12-07 (Day 1) | `riya.tripsplit@okicici` | Full-trip traveler (paid ₹2,400 dinner) |
| **Karan** | Member | 2026-12-07 (Day 1) | `karan.tripsplit@okhdfcbank` | Full-trip traveler (paid ₹1,200 scooter rental) |
| **Neha** | Member | 2026-12-10 (Day 4) | `—` | **Late joiner** (excluded from Day 1 & Day 2 expenses) |

### 5-Minute Evaluation Path

1. **Open the Demo Trip:** Click **Try the Demo Trip (Rajasthan)** on the home page (or visit `/trip/trip-rajasthan-demo`). Notice the top-bar persona switcher (`Aman (Admin)`, `Riya`, `Karan`, `Neha`), the **Live** sync badge, and the **Reset Demo** button in the top navbar.
2. **Inspect Route & Map:** Open **Route (5)** to view `Delhi → Jaipur → Ajmer → Pushkar → Udaipur` with per-leg modes (`train`, `car`, `car`, `bus`). Toggle **List / Map** to view the interactive Leaflet + OpenStreetMap route map. Try inserting or editing a stop — adjacent travel modes are preserved automatically.
3. **Verify Late-Joiner Exclusion:** Open **Expenses (3)** and notice Neha was charged **₹0** for **Jaipur Hotel Booking (Fixed)** (`2026-12-07`) and **Jaipur Dinner (Day 2)** (`2026-12-08`), and **₹300** for **Pushkar Scooter Rental (Day 4)** (`2026-12-10`). Switch to **Neha** in the top navbar and use the **Charged / Excluded** filter pill.
4. **Check Expense Transparency:** Click **Why was I charged?** on any expense card to inspect the exact split formula, each member's inclusion status, and plain-English reason (`joined_after`, `left_before`, `admin_override`, etc.). Try adding an expense with **Percentage (%)** or **Weighted Shares**.
5. **Inspect Minimized Settlement & UPI QR:** Open **Settle & Charts** to see the 3 minimized transfers (`Karan → Aman ₹2,900`, `Riya → Aman ₹1,700`, `Neha → Aman ₹300`), scannable **QR** codes, `upi://pay` links, **Mark Paid** progress tracker, and **WhatsApp / Copy Summary / Export PDF** buttons. Click **Reset Demo** in the navbar anytime to restore the original Rajasthan dataset.

### Testing the Late-Joiner Rule on a New Trip

1. Click **Create a Trip** on the home page, set trip dates, your Admin name, and a password.
2. Copy the invite link (`/join/<JOIN_CODE>`) and open it in an incognito window (or sign out and join) with a second account.
3. Join dates are **server-recorded** in `TRIP_TIMEZONE` (`Asia/Kolkata`) on `/join/[code]` and cannot be self-edited by the joiner.
4. To simulate a mid-trip join date on a new trip, sign in as the Trip Admin, open the **Group** tab, adjust the member's **Joined** date picker, and click **Set Join**.

---

## 2. Overview

Group trips break spreadsheet-style expense trackers because itineraries change mid-trip, people join late or leave early, and manual IOU settlement creates unnecessary back-and-forth payments. **TripSplit** unifies a shared multi-stop route planner with a deterministic expense ledger so every route edit preserves travel modes and every rupee stays accounted for.

**All money logic is deterministic code (`lib/money/`); no LLM is ever involved in calculating splits, balances, or settlements.** Every amount is stored in integer minor units (paise), balances are derived strictly from verified splits, and settlement plans use an exact subset-partition algorithm to minimize transfers.

---

## 3. Features

Core requirements checklist mapped to sections 4.1–4.7 of the problem statement:

| Spec | Requirement | Status | Where to see it in the app |
|---|---|---|---|
| **4.1** | Create trip, 8-char invite code & `/join/[code]` link | Done | Home page → **Create a Trip**; **Group** tab → **Copy Invite Link** |
| **4.1** | Join mid-trip with server-recorded join date; mark early exit / reactivate | Done | `/join/[code]` (server-controlled date); **Group** tab → **Mark Left** / **Reactivate** / **Set Join** |
| **4.1** | Admin vs. Member roles + multi-user live sync (3s polling) | Done | Top navbar (`Demo user` switcher / `Switch`, `Live` sync indicator, `Close & Settle`) |
| **4.2** | Origin, destination, unlimited stops; insert mid-route, edit, delete, reorder | Done | **Route** tab (`+ Insert Stop`, edit, reorder arrows, delete) |
| **4.2** | Per-leg mode (`car`, `bus`, `train`, `flight`, `bike`, `walking`) + arrival/departure/stay/notes | Done | **Route** tab → leg mode dropdown & stop cards; preserved across edits |
| **4.3** | Expense fields, Equal / Exact / Percentage / Shares splits, Fixed/Advance flag | Done | **Expenses** tab → **+ Add Expense** |
| **4.3** | Automatic late-joiner & early-leaver exclusion + Admin Override + audit trail | Done | **Expenses** tab → participant eligibility list & **Admin Include** button |
| **4.4** | Live derived balances (`Paid`, `Share`, `Net`) & active traveler metrics | Done | **Overview** tab → **Live Net Balances** & KPI cards |
| **4.5** | Closed-trip summary, category pie chart, day-wise trend chart, paid vs. consumed bar chart | Done | Top navbar → **Close & Settle** → **Settle & Charts** tab |
| **4.5** | Minimized settlement transfers | Done | **Settle & Charts** tab → **Minimized Settlement Plan** |
| **4.6** | Mobile-first responsive UI, loading/empty/error states | Done | Responsive Tailwind v4 layout across `/`, `/join/[code]`, `/trip/[id]`; **Expenses** tab inline `+ Add Expense` form |
| **4.7** | Live public Vercel URL + GitHub repository | Done | https://trip-split-z9kh.vercel.app/ & GitHub link above |

---

## 4. Extra Features

Only features implemented and verified in the codebase are listed below:

| Feature | What it does | Where to find it in the app | Why it matters |
|---|---|---|---|
| **Interactive Route Map** | Renders stops with custom pins and color-coded leg polylines on OpenStreetMap, geocoding new stops via Nominatim with graceful list fallback | **Route** tab → **Map** toggle | Gives instant spatial context for road, rail, and flight legs without paid map keys |
| **Percentage (%) & Weighted Shares splits** | Supports arbitrary percentages (validated to 100%) and fractional shares using `BigInt` largest-remainder rounding | **Expenses** tab → `+ Add Expense` → **Split Type** | Covers unequal rooms, cab shares, and couple splits without manual paise math |
| **"Why was I charged?" explainer** | Shows exact formula, inclusion/exclusion badge, and plain-English explanation per member alongside Charged/Excluded filters | **Expenses** tab → **Why was I charged?** on any expense | Eliminates group disputes over late-joiner exclusions and remainder paise |
| **Exact debt minimisation (<= 14 people)** | Bitmask DP partitions zero-sum subsets to guarantee the mathematical minimum number of transfers (`N - maxGroups`) | **Settle & Charts** tab → **Minimized Settlement Plan** | Solves greedy counterexamples and collapses cycles down to true optimal transfers |
| **UPI payment links & QR codes** | Generates NPCI `upi://pay` deep links (`Pay <Name> ₹X`) and scannable SVG QR codes for INR transfers with inline UPI ID editing | **Settle & Charts** tab → **Pay** / **QR** & **Group** tab | Turns settlement plans into one-tap UPI payments on mobile |
| **Mark settlements as paid + progress tracker** | Persists paid status per transfer, displays settlement date, and tracks Paid vs. Remaining balance | **Settle & Charts** tab → **Settlement Progress** & **Mark Paid** | Prevents double payments while settling up after the trip |
| **WhatsApp, text & PDF settlement export** | Copies formatted ledger text, opens WhatsApp (`wa.me`), downloads `.txt`, or triggers clean print-to-PDF layout | **Settle & Charts** tab → **Copy Summary / WhatsApp / Export PDF / .txt** | Lets the group share final balances immediately in chat |
| **Expense editing + 409 optimistic concurrency** | Tracks integer `version` on stops, members, and expenses; returns HTTP `409`, refreshes data, and keeps unsaved form edits | **Expenses** / **Route** / **Group** tabs → Edit (`Pencil` icon) | Prevents silent last-write-wins overwrites during simultaneous edits |
| **Activity log audit trail** | Logs trip creation, joins, stop edits, expense edits (`old → new`), admin overrides, and settlements | **Group** tab → **Activity Log** | Keeps every admin override and expense modification transparent |
| **Visibility-aware 3s sync + Live indicator** | Polls `/api/trips/[id]/version`, skips background tabs, backs off on network drops, and displays **Live / Reconnecting…** | Top navbar → **Live** status chip | Keeps devices in sync without hammering serverless database connections |
| **One-click Demo Switcher & Reset Demo** | Switches active demo user (`Aman`, `Riya`, `Karan`, `Neha`) without password prompts and restores the Rajasthan seed with 30s cooldown | Top navbar inside Demo Trip (`DEMO123`) | Lets evaluators test Admin vs. Member permissions and reset cleanly in seconds |
| **Privacy-scoped Home trip list** | Home page lists only the public Demo Trip plus trips for which the browser holds a valid signed session cookie | Home page (`/`) → **Your Trips** | Prevents unrelated private trips created on the shared instance from leaking |

---

## 5. Screenshots

> Capture screenshots from https://trip-split-z9kh.vercel.app/ following [docs/screenshots/README.txt](docs/screenshots/README.txt) and save them under `docs/screenshots/`.

| View | Preview |
|---|---|
| Home & Demo Entry | ![Home Dashboard](docs/screenshots/dashboard.png) |
| Route Planner (List View) | ![Route List View](docs/screenshots/route-list.png) |
| Interactive Route Map (Leaflet) | ![Route Map View](docs/screenshots/route-map.png) |
| Add Expense (Percent & Shares Split) | ![Add Expense Form](docs/screenshots/add-expense.png) |
| Live Net Balances (Overview) | ![Live Net Balances](docs/screenshots/live-balances.png) |
| "Why Was I Charged?" Explainer | ![Why Was I Charged](docs/screenshots/why-charged.png) |
| Closed-Trip Analysis & Charts | ![Closed Trip Analytics](docs/screenshots/closed-analysis.png) |
| Minimized Settlement & UPI QR Code | ![Settlement & UPI QR](docs/screenshots/settlement-upi-qr.png) |
| Mobile Responsive View | ![Mobile View](docs/screenshots/mobile-view.png) |

---

## 6. Tech Stack

| Layer | Technology (from `package.json`) | Why it was chosen |
|---|---|---|
| **Framework & UI** | Next.js `^15.5.29` (App Router) + React `^19.3.1` | Unified SSR pages, client workspaces, and REST API routes in one Vercel deployment |
| **Language & Styling** | TypeScript `^5.8.3` + Tailwind CSS `^4.3.5` + Lucide React `^1.88.0` | End-to-end type safety across DB, API, money engine, and responsive mobile-first UI |
| **Database** | PostgreSQL on Supabase (`pg ^8.23.1` transaction pooler) | ACID transactions with row-level `SELECT ... FOR UPDATE` locking and relational integrity |
| **Validation** | Zod `^4.6.7` | Strict runtime schema validation with clear field-level HTTP 400 error messages |
| **Auth & Sessions** | Node `crypto.scryptSync` + HMAC-SHA256 signed `HttpOnly` cookies | Zero external auth lock-in while enforcing real Admin vs. Member permissions |
| **Charts** | Recharts `^3.11.3` | Responsive category, day-wise, and paid-vs-consumed trip analysis visualizations |
| **Route Maps** | Leaflet `^1.9.4` + OpenStreetMap + Nominatim | Interactive multi-stop map and geocoding with zero API key requirement |
| **UPI QR** | `qrcode.react ^4.2.0` | Client-side SVG QR rendering for NPCI `upi://pay` payment links |
| **Testing** | Vitest `^5.1.2` + `tsx ^4.23.15` | Fast unit, property, leg-reconciliation, auth, and optional Postgres integration tests |
| **Hosting** | Vercel | Zero-config serverless Next.js hosting with SSL and environment management |

---

## 7. Architecture

```mermaid
flowchart LR
  Browser["Browser (React 19 / Next.js UI)"] -- "REST JSON + 3s /version poll" --> API["Next.js App Router API Routes (Vercel)"]
  API --> Auth["Signed Cookie Sessions & Zod (lib/auth, lib/validation)"]
  API --> Money["Pure Money Engine (lib/money/)"]
  API --> Store["Transactional Store (lib/store/db.ts + FOR UPDATE)"]
  Store --> DB[("Supabase PostgreSQL")]
  API -. "Optional geocoding (3s timeout, null fallback)" .-> Nominatim["OpenStreetMap Nominatim"]
```

*External service resilience:* Stop geocoding calls Nominatim with a 3-second timeout and 1-request/sec throttle; if it times out or returns no match, the stop saves normally with `lat/lng = null` and appears in the route list and map fallback banner. No LLM or external API is ever in the critical booking/expense path.

### Key Design Decisions

- **Integer minor units only:** Every monetary amount (`amount_minor`, `share_minor`) is stored as an integer in paise/cents (`BIGINT` in Postgres) to prevent floating-point drift.
- **Derived balances, never cached totals:** Net balances and settlement transfers are always recomputed deterministically from committed `expenses` and `expense_splits`.
- **Per-trip `SELECT ... FOR UPDATE` locking:** Every mutation wraps inside a Postgres transaction that locks the `trips` row first (`withTrip` in [lib/store/db.ts](lib/store/db.ts)), serializing concurrent writes to the same trip cleanly across serverless instances.
- **Optimistic `version` checks:** `stops`, `members`, and `expenses` carry an integer `version` column. Editing a stale record returns HTTP `409`, refreshes the workspace bundle, and preserves unsaved inputs.
- **Server-controlled join dates:** `/api/trips/[id]/join` ignores any client-submitted date and records `todayInTimezone()` (`Asia/Kolkata` by default) plus a full `joined_at_ts` audit timestamp.
- **Isolated money engine:** `lib/money/` has zero framework, database, or network imports so all math runs identically in SSR, API routes, client previews, and Vitest.

### Database Schema (`supabase/schema.sql`)

| Table | Purpose |
|---|---|
| `trips` | Trip metadata, dates, 2-decimal `currency`, unique `join_code`, `status`, integer `version` |
| `members` | Travelers per trip, `role` (`admin` / `member`), `joined_at`, `joined_at_ts`, `left_at`, `upi_id`, `password_hash`, `version` |
| `stops` | Ordered itinerary stops (`position`, `name`, `arrival_at`, `departure_at`, `stay_duration`, `notes`, `lat`, `lng`, `version`) |
| `legs` | Consecutive `from_stop_id → to_stop_id` segments with travel `mode` |
| `expenses` | Expense header, integer `amount_minor`, `category`, `expense_date`, `paid_by`, `split_type`, `is_fixed_cost`, `split_weights`, `version` |
| `expense_splits` | Per-member integer `share_minor` rows summing strictly to `amount_minor` |
| `settlement_payments` | Tracks `is_paid` and `paid_at` per `(trip_id, from_member_id, to_member_id, amount_minor)` transfer |
| `activity_log` | Chronological audit log of trip, route, member, expense, override, and settlement actions |
| `login_attempts` | Schema table reserved for rate-limiting state |

---

## 8. How the Money Logic Works

### 8.1 Late-Joiner & Early-Leaver Rule

In [lib/money/split.ts](lib/money/split.ts), `evaluateMemberEligibility` compares `expenseDate` against each member's `joinedAt` and optional `leftAt` calendar dates (`YYYY-MM-DD`, inclusive on both endpoints):

```ts
const joinedBeforeOrOn = compareDateStrings(member.joinedAt, expenseDate) <= 0;
const notLeftYet = !member.leftAt || compareDateStrings(expenseDate, member.leftAt) <= 0;
```

- **Default rule:** A member joining after `expenseDate` (`joined_after`) or leaving before `expenseDate` (`left_before`) is automatically excluded (`₹0.00`).
- **Fixed / advance costs (`isFixedCost`):** Flagged visibly in the ledger so the group knows an upfront booking precedes later joiners; exclusion still follows the date/selection rules unless overridden.
- **Admin override:** Only a Trip Admin can pass `overrideMemberIds` to include a date-ineligible member (`reason: "admin_override"`), which is recorded in `activity_log`.
- **Server-controlled join date:** New joiners get `todayInTimezone()` (`Asia/Kolkata` default) on the server so UTC midnight offsets cannot shift an Indian user's join date onto the previous day.

### 8.2 Rounding & Exact Minor-Unit Conservation

- **Equal splits:** `base = Math.floor(amountMinor / count)` and `remainder = amountMinor % count`. One extra minor unit (`base + 1`) is given to `remainder` participants starting at `hashSeed(expenseId) % count` (or index `0` if unseeded), rotating rounding pennies across expenses so no single person repeatedly pays extra.
- **Example (`₹1,000` among 3):** `100000` paise divided by `3` produces `[33334, 33333, 33333]` paise (`₹333.34 + ₹333.33 + ₹333.33 = ₹1,000.00`).
- **Percentage & Weighted Shares:** `splitByWeightsLargestRemainder` uses exact `BigInt` Hamilton (largest-remainder) allocation: percentages scale to basis points (must sum to `10000` = `100%`), fractional shares scale by `100`, integer floors are assigned, and leftover paise go to the highest fractional remainders (tie-broken by rotated seed index).

### 8.3 Net Balances

For each member, `computeMemberBalances` computes:

```text
netMinor = paidMinor - consumedMinor
```

Because `paidMinor` counts the full expense amount paid by the payer and `consumedMinor` sums all `shareMinor` values owed by each member (including the payer's own share when included), a payer's own share cancels out automatically and `sum(netMinor)` across all members is always identically `0`.

### 8.4 Debt Simplification

Minimizing the exact number of cash transfers from arbitrary net balances is NP-hard in general (equivalent to maximum zero-sum subset partitioning). In [lib/money/settle.ts](lib/money/settle.ts):

- **`n <= 14` non-zero balances:** `simplifyDebts` runs a bitmask dynamic program (`dp[mask]`) to find the maximum partition into disjoint zero-sum subsets, producing the **guaranteed minimum** `n - maxGroups` transfers and collapsing circular debts (`A → B → C → A`) to zero transfers.
- **`n > 14` non-zero balances:** Falls back cleanly to deterministic largest-creditor / largest-debtor greedy matching.

### 8.5 Worked Rajasthan Example (Verified Output from `lib/store/seed.ts`)

Running `computeTripSummary` directly on the seeded **Rajasthan Trip** produces:

#### Seeded Expenses

| Date | Title | Category | Paid By | Eligible Participants | Split Each | Total |
|---|---|---|---|---|---|---|
| `2026-12-07` | Jaipur Hotel Booking (Fixed) | `stay` | Aman | Aman, Riya, Karan *(Neha excluded: joined Dec 10)* | ₹3,000.00 | ₹9,000.00 |
| `2026-12-08` | Jaipur Dinner (Day 2) | `food` | Riya | Aman, Riya, Karan *(Neha excluded: joined Dec 10)* | ₹800.00 | ₹2,400.00 |
| `2026-12-10` | Pushkar Scooter Rental (Day 4) | `transport` | Karan | Aman, Riya, Karan, Neha | ₹300.00 | ₹1,200.00 |
| **Total** | | | | | | **₹12,600.00** |

#### Member Ledger & Net Balances

| Member | Paid | Consumed (Fair Share) | Net Balance | Meaning |
|---|---|---|---|---|
| **Aman** | ₹9,000.00 | ₹4,100.00 | **+₹4,900.00** | Group owes Aman ₹4,900.00 |
| **Riya** | ₹2,400.00 | ₹4,100.00 | **-₹1,700.00** | Riya owes ₹1,700.00 |
| **Karan** | ₹1,200.00 | ₹4,100.00 | **-₹2,900.00** | Karan owes ₹2,900.00 |
| **Neha** | ₹0.00 | ₹300.00 | **-₹300.00** | Neha owes ₹300.00 |
| **Sum** | **₹12,600.00** | **₹12,600.00** | **₹0.00** | Ledger invariant holds |

#### Minimized Final Settlement (3 Transfers)

1. **Karan → Aman:** ₹2,900.00
2. **Riya → Aman:** ₹1,700.00
3. **Neha → Aman:** ₹300.00

### 8.6 Concurrency Control

Every write executes inside a PostgreSQL `BEGIN ... COMMIT` transaction locking the parent `trips` row (`SELECT ... FOR UPDATE`). Additionally, `updateStop`, `updateMember`, and `updateExpense` validate `expectedVersion`. If another collaborator modified the item first, the API throws `ConflictError` (**HTTP 409**), and the UI refreshes the latest trip state while keeping the user's unsaved form values intact so nothing is lost.

---

## 9. Edge Cases Handled

Mapped to Section 5 of the problem statement with exact proofs from `tests/`:

| # | Edge Case Scenario | How TripSplit Handles It | Proof (test file & exact test name) |
|---|---|---|---|
| 1 | **Uneven split / rounding** (₹1,000 among 3) | Splits integer paise into `33334 + 33333 + 33333` and rotates remainder paise across expense seeds | [tests/money.test.ts](tests/money.test.ts): `distributes remainder paise so equal splits sum exactly`; [tests/phase1.test.ts](tests/phase1.test.ts): `rotates remainder paise fairly across seeded expenses` |
| 2 | **Late joiner added mid-trip** | Automatically excludes member from expenses dated before `joinedAt` unless a Trip Admin enables **Admin Include** override | [tests/money.test.ts](tests/money.test.ts): `excludes late joiners by default unless overridden by Admin`, `matches the Rajasthan worked example from README and PS` |
| 3 | **Member joins or leaves on exact expense date** | Both `joinedAt <= expenseDate` and `expenseDate <= leftAt` are inclusive on calendar day `YYYY-MM-DD` | [tests/phase1.test.ts](tests/phase1.test.ts): `includes members joining or leaving exactly on the expense date` |
| 4 | **Early leaver** | Expenses after `leftAt` automatically exclude the departed member and adjust per-person shares | [tests/money.test.ts](tests/money.test.ts): `excludes early leavers from expenses after their exit date` |
| 5 | **Payer did not participate / payer joined late** | Payer receives full credit without being assigned a share; warns if payer's `joinedAt` is after `expenseDate` | [tests/phase1.test.ts](tests/phase1.test.ts): `handles payer not in split and warns if payer joined after expense date` |
| 6 | **Circular & complex multi-party debts** | Collapses `A → B → C → A` to 0 transfers and uses bitmask DP for exact optimal transfers across 2,000 random trips | [tests/money.test.ts](tests/money.test.ts): `collapses circular debts (A -> B -> C -> A)`; [tests/phase1.test.ts](tests/phase1.test.ts): `satisfies zeroing-out and exact optimality across 2,000 random trips` |
| 7 | **Exact / percent / shares mismatch or ineligible split assignment** | Rejects mismatched totals (`Exact` != total, `Percent` != 100%) and rejects non-zero shares assigned to excluded members | [tests/money.test.ts](tests/money.test.ts): `handles exact splits and rejects mismatched totals`; [tests/phase1.test.ts](tests/phase1.test.ts): `gives a clear error when exact split assigns non-zero share to an ineligible member`; [tests/phase4.test.ts](tests/phase4.test.ts): `rejects assigning non-zero percentage or share to a late joiner` |
| 8 | **Mid-route stop insertion, deletion & reordering** | `rebuildLegs` preserves untouched leg IDs, propagates `A→B` mode onto `A→X` and `X→B` on insertion, and inherits `A→X` on deletion | [tests/legs.test.ts](tests/legs.test.ts): `inherits old A->B mode on both new legs when inserting in the middle and keeps untouched leg IDs`, `inherits A->X mode when deleting middle stop X between A and B`, `preserves adjacent pairs and falls back to incoming destination mode on reorder` |
| 9 | **Concurrent edits (HTTP 409) & closed-trip lock** | Stale `expectedVersion` and mutations on closed trips throw `ConflictError` mapped to HTTP 409 | [tests/phase1.test.ts](tests/phase1.test.ts): `maps optimistic concurrency and closed-trip ConflictError to HTTP 409`; [tests/db.test.ts](tests/db.test.ts): `enforces closed-trip 409, optimistic concurrency 409, expense editing, and privacy filtering` *(runs when `TEST_DATABASE_URL` is set)* |

---

## 10. Authentication and Roles

Real trips use simple **name + password accounts** (`scrypt` salted hashes in `password_hash`, signed HMAC-SHA256 `HttpOnly` session cookies in `lib/auth/session.ts`) specifically so **Trip Admin vs. Member permissions are genuinely enforced** on the server. The Demo Trip (`DEMO123`) needs no sign-in and provides one-click persona buttons.

| Action | Trip Admin | Member | Guest (Unauthenticated) |
|---|---|---|---|
| View trip, route, map, explainer, balances & charts | Yes | Yes | Yes (Demo opens as Aman) |
| Add/edit/reorder/delete stops & change leg travel modes (open trip) | Yes | Yes | No |
| Add expenses & edit/delete own paid/logged expenses (open trip) | Yes | Yes | No |
| Edit/delete **any** member's expenses | Yes | No | No |
| Override late-joiner / early-leaver eligibility (`Admin Include`) | Yes | No | No |
| Change member role, join date (`Set Join`), or `leftAt` status | Yes | No | No |
| Edit own UPI ID (Admin can edit any member's UPI ID) | Yes (any) | Yes (own) | No |
| Close & Settle trip or Reopen closed trip | Yes | No | No |
| Toggle **Mark Paid** on a settlement transfer (even when closed) | Yes (any) | Yes (own payer/payee) | No |

---

## 11. Setup and Installation

### Option A: Run Locally (Fallback)

All persistence uses PostgreSQL (`DATABASE_URL`), so local runs connect to the same Supabase Postgres setup as production.

**Prerequisites:** Node.js 20+, npm, and a free [Supabase](https://supabase.com/) PostgreSQL project.

1. **Clone and install dependencies:**
   ```bash
   git clone https://github.com/princx0x/TripSplit.git
   cd TripSplit
   npm install
   ```
2. **Create `.env.local` from `.env.example`:**
   ```bash
   cp .env.example .env.local
   ```
   Fill in:
   - `DATABASE_URL` — Supabase **Transaction Pooler** URI (port `6543`; URL-encode special characters in the password if any).
   - `AUTH_SECRET` — random 32+ character string (e.g., `openssl rand -hex 32`).
   - `TRIP_TIMEZONE=Asia/Kolkata` and `NEXT_PUBLIC_APP_URL=http://localhost:3000`.
3. **Initialize the database schema:** Open your Supabase **SQL Editor**, paste the contents of [supabase/schema.sql](supabase/schema.sql), and click **Run** (the script is idempotent).
4. **Seed the Rajasthan demo trip:**
   ```bash
   npx tsx scripts/seed.ts
   ```
   *(Pass `--reset` anytime to reset `trip-rajasthan-demo` cleanly.)*
5. **Run tests and start the dev server:**
   ```bash
   npm test
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) and verify health at [http://localhost:3000/api/health](http://localhost:3000/api/health).

### Option B: Deploy on Vercel + Supabase

1. Create a Supabase project, open **SQL Editor**, and run [supabase/schema.sql](supabase/schema.sql).
2. Run `npx tsx scripts/seed.ts` locally against that `DATABASE_URL` to populate the Rajasthan demo trip.
3. Import the GitHub repository into **Vercel** (Next.js preset).
4. In **Vercel Project Settings → Environment Variables**, add:
   - `DATABASE_URL` (Supabase transaction pooler URL)
   - `AUTH_SECRET` (32+ char random secret)
   - `TRIP_TIMEZONE=Asia/Kolkata`
   - `NEXT_PUBLIC_APP_URL=https://trip-split-z9kh.vercel.app`
5. Deploy and verify `GET /api/health` returns `{"ok":true}` (`HTTP 200`).

---

## 12. Environment Variables

| Variable | Required | Description | Where to get it |
|---|---|---|---|
| `DATABASE_URL` | **Required** | PostgreSQL connection string (Supabase transaction pooler, port `6543`) | Supabase → Project → Connect → Transaction Pooler |
| `AUTH_SECRET` | **Required** (prod) | Secret (`>= 32` chars) used to sign `tripsplit_sessions` HTTP-only cookies | Generate locally (`openssl rand -hex 32`) |
| `TRIP_TIMEZONE` | Optional | IANA timezone for server join dates (defaults to `Asia/Kolkata`) | Standard tz name (`Asia/Kolkata`) |
| `NEXT_PUBLIC_APP_URL` | Optional | Base URL used when formatting shareable invite links | `http://localhost:3000` or your Vercel URL |
| `GEMINI_API_KEY` | Optional | Reserved placeholder in `.env.example`; currently unused by the app | Not required — core app runs without any AI key |

Exact contents of [.env.example](.env.example):

```dotenv
# Postgres (Supabase transaction pooler connection string)
DATABASE_URL=
# Random string, at least 32 chars. Generate: openssl rand -hex 32
AUTH_SECRET=
# Used to compute "today" and join dates
TRIP_TIMEZONE=Asia/Kolkata
# Base URL used when building invite links
NEXT_PUBLIC_APP_URL=http://localhost:3000
# Optional: only for the AI stop guide (Phase 4). The app must work without it.
GEMINI_API_KEY=
```

`.gitignore` excludes `.env`, `.env.*` (with `!.env.example`), `node_modules/`, `.next`, `data/`, `.vercel`, `*.zip`, `ps.pdf`, and `DETAILED_DOCS.md`.

---

## 13. Running Tests

```bash
npm test              # Runs unit, property, leg-reconciliation, auth, and validation tests
npx tsc --noEmit      # TypeScript strict check
npm run build         # Next.js production build check
npm run test:db       # Optional Postgres integration test (requires TEST_DATABASE_URL)
```

Current verified test status (`npm test`): **29 passed across 5 test files**, **1 skipped** (`tests/db.test.ts`, runs when `TEST_DATABASE_URL` is set):

- [tests/money.test.ts](tests/money.test.ts) (8 tests): rounding conservation, exact splits, late joiners & overrides, early leavers, circular debt collapse, Rajasthan worked example, explainer report, UPI deep links.
- [tests/phase1.test.ts](tests/phase1.test.ts) (8 tests): bitmask-DP optimality counterexamples, 2,000-trip random fuzz verification, seeded remainder rotation, inclusive boundary join/exit dates, payer-not-in-split warnings, exact-split ineligible errors, validation schemas, HTTP `409` conflict mapping.
- [tests/phase4.test.ts](tests/phase4.test.ts) (5 tests): percentage & weighted shares splits, `BigInt` largest-remainder rounding, sum != `100%` rejection, late-joiner weight rejection, Zod schema checks.
- [tests/legs.test.ts](tests/legs.test.ts) (6 tests): untouched leg ID preservation, mid-route insertion mode propagation, explicit first-leg override, deletion inheritance, reordering fallback.
- [tests/auth.test.ts](tests/auth.test.ts) (2 tests): `scrypt` password hashing/verification, signed session cookie verification & tamper rejection.
- [tests/db.test.ts](tests/db.test.ts) (1 integration test, skipped without `TEST_DATABASE_URL`): full Postgres round-trip covering closed-trip `409`, concurrent edit `409`, expense editing, and privacy-scoped trip listing.

---

## 14. Project Structure

```text
TripSplit/
├── app/
│   ├── api/
│   │   ├── health/route.ts               # GET /api/health DB connectivity probe
│   │   └── trips/                        # Trip CRUD, auth, join, stops, legs, expenses, settlements, /version
│   ├── join/[code]/page.tsx              # Public invite & mid-trip join flow
│   ├── trip/[id]/page.tsx                # SSR Trip Workspace entry
│   ├── error.tsx                         # Friendly DB / runtime error boundary
│   └── page.tsx                          # SSR home page (privacy-scoped trips)
├── components/
│   ├── ExpensesTab.tsx                   # Expense form (equal/exact/percent/shares) + "Why was I charged?"
│   ├── HomeClient.tsx                    # Landing page, Create Trip modal, Join Code bar
│   ├── MembersTab.tsx                    # Invite link, Admin join/exit/role editor, Activity Log
│   ├── RouteMap.tsx                      # Client-only Leaflet + OpenStreetMap route map
│   ├── RouteTab.tsx                      # Shared multi-stop planner with List/Map toggle
│   ├── SettlementTab.tsx                 # KPIs, Recharts analytics, UPI QR, Mark Paid, WhatsApp/PDF export
│   └── TripWorkspace.tsx                 # Top navbar, demo switcher, 3s visibility-aware sync, Overview
├── lib/
│   ├── auth/                             # Cookie sessions, scrypt hashing, HTTP error mapping, reset rate limit
│   ├── money/                            # Isolated pure deterministic ledger (split, settle, explain, upi)
│   ├── route/                            # Pure leg reconciliation (legs.ts) & Nominatim geocoder (geocode.ts)
│   ├── store/                            # Postgres pooler (pool.ts), transactional queries (db.ts), demo seed
│   ├── env.ts / time.ts / validation.ts  # Env checks, timezone calendar dates, Zod schemas
├── scripts/seed.ts                       # CLI demo seeder (npx tsx scripts/seed.ts [--reset])
├── supabase/schema.sql                   # Idempotent Postgres DDL & column upgrades
└── tests/                                # Vitest suite (money, legs, auth, phase1, phase4, db integration)
```

---

## 15. AI Usage and Declarations

- **Event window:** Developed for the **GDG IIT Patna × Hack2Skill "TripSplit" Hackathon** within the competition window (7 Dec 09:00 IST – 8 Dec 18:00 IST).
- **Use of AI coding assistants:** AI coding assistants were used during scaffolding, Postgres migration refactoring, test authoring, and documentation drafting. All generated code was verified via TypeScript (`npx tsc --noEmit`), Next.js production builds (`npm run build`), Vitest suites (`npm test`), and manual deployment checks.
- **No LLM in the money path:** Every split, remainder allocation, balance calculation, and debt simplification in `lib/money/` is 100% deterministic integer math covered by unit and 2,000-trip property tests. No LLM is called anywhere at runtime in TripSplit.
- **Open-source libraries:** Built on Next.js, React, TypeScript, Tailwind CSS, Lucide React, `pg`, Zod, Recharts, Leaflet / OpenStreetMap, `qrcode.react`, and Vitest (versions listed in Section 6).

---

## 16. Known Limitations

- **Polling-based sync:** Collaborator sync polls `/api/trips/[id]/version` every 3 seconds when the browser tab is visible rather than pushing real-time WebSocket events.
- **Best-effort geocoding:** Newly added stops rely on OpenStreetMap Nominatim (throttled to 1 req/sec with a 3-second timeout); obscure place names may fall back to list-only display until coordinates are resolvable.
- **Single currency per trip (2-decimal allowlist):** Trips use one base currency chosen from `INR`, `USD`, `EUR`, `GBP`, `AED`, `THB`, and `SGD` with `/ 100` minor-unit formatting.
- **Reserved database/env placeholders:** `login_attempts` (in `supabase/schema.sql`) and `GEMINI_API_KEY` (in `.env.example`) are present as unused optional placeholders because authentication rate-limiting and the optional AI stop guide were intentionally omitted to keep the core ledger focused and reliable.
- **DB integration test requires `TEST_DATABASE_URL`:** `tests/db.test.ts` skips during `npm test` unless `TEST_DATABASE_URL` is configured.

---

## 17. Author and Acknowledgements

- **Author:** [TODO: add your full name] ([TODO: add GitHub / LinkedIn / portfolio link])
- **Repository:** https://github.com/princx0x/TripSplit
- **Acknowledgements:** Thank you to **GDG IIT Patna** and **Hack2Skill** for hosting the TripSplit hackathon and designing a thoughtful real-world financial edge-case problem statement.
