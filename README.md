<div align="center">

# 🧭 TripSplit

**Plan multi-stop group trips together, track expenses as you go, and settle up fairly with the fewest possible payments.**

Built for the **GDG IIT Patna × Hack2Skill** hackathon — Problem Statement 1: **TripSplit**.

</div>

---

## 🎯 Overview

Group trips are fun to plan and painful to settle. Plans live in chat groups, costs live in someone's notes app, and one person ends up spending hours working out who owes whom.

**TripSplit** is a collaborative web application where a group can:

1. **Plan** a shared multi-stop route with any number of intermediate stops and a travel mode for every leg.
2. **Collaborate** across members, including people who join mid-trip or leave early, with role-based permissions.
3. **Track** shared expenses as the trip progresses with automatic eligibility enforcement and exact integer rounding.
4. **Settle** at the end with interactive spending charts, UPI payment links & QR codes, and a minimized set of transfers.

All money calculations are deterministic TypeScript pure functions with unit and property tests. **No LLM is ever involved in calculating money.**

---

## 🔑 Live Demo & Quick Access for Evaluators

| Item | Details |
|---|---|
| **Live URL** | `[Add your deployed Vercel URL after running the deploy checklist]` |
| **Pre-filled Demo Trip** | Click **"Try the Demo Trip (Rajasthan)"** on the home page, or open `/join/DEMO123` |
| **Demo Access** | **Real trips use simple name + password accounts so roles are enforced. The demo trip needs no sign-in.** |
| **Demo Accounts** | `Aman` (Admin), `Riya` (Member), `Karan` (Member), `Neha` (Late-joining Member, Day 4) — shared demo password: `demo123` |
| **1-Click Persona Switch** | The demo trip opens already signed in as **Aman (Admin)**, with one-click buttons in the header to switch between **Aman**, **Riya**, **Karan**, and **Neha** |
| **Reset Demo Data** | Click **"Reset Demo"** in the trip header (restores the Rajasthan scenario; 30-second cooldown) |

The demo trip reproduces the sample scenario from the problem statement: **Delhi → Jaipur → Ajmer → Pushkar → Udaipur**, with **Aman**, **Riya**, **Karan**, and Day-4 late joiner **Neha**.

---

## ✅ Features

### Trip and Group Management
- [x] Create a trip with name, origin, destination, dates, initial travel mode, and base currency (`INR`, `USD`, `EUR`, `GBP`, `AED`, `THB`, `SGD` — all 2-decimal currencies stored in integer minor units)
- [x] Invite others via shareable link (`/join/[code]`) and 8-character join code
- [x] Join an ongoing trip at any time — join date is recorded server-side in the trip timezone (`Asia/Kolkata` by default via `TRIP_TIMEZONE`) along with an audit timestamp (`joinedAtTs`)
- [x] Mark a member as left/inactive from a given date (`leftAt`), reactivate them, or adjust join date (Trip Admin)
- [x] Roles: **Trip Admin** (manages roles, join/exit dates, admin expense overrides, and closing/reopening the trip) and **Member**
- [x] Real-time-like collaborative sync: visibility-aware 3-second version polling (`/api/trips/[id]/version`) with immediate focus refresh, exponential backoff, and a live `Live` / `Reconnecting…` status indicator
- [x] Closed-trip enforcement on the server (`HTTP 409` on mutations while closed, while allowing settlement tracking and Admin reopen)

### Route Planning
- [x] Origin, destination, and unlimited intermediate stops
- [x] Add, edit, remove (minimum 2 stops kept), reorder, and insert stops mid-route
- [x] Travel mode per consecutive leg: `car` (Car / Cab), `bus`, `train`, `flight`, `bike` (Bike / Scooter), `walking`
- [x] Smart leg reconciliation (`lib/route/legs.ts`): untouched legs retain their IDs and modes, mid-route insertions inherit the spanned leg's mode, and deleting a middle stop inherits the incoming leg's mode
- [x] Per-stop arrival/departure date-time, duration of stay, and notes

### Expense Tracking & Concurrency
- [x] Title, amount, category (`stay`, `food`, `transport`, `activities`, `shopping`, `other`), date, payer, and participants
- [x] Add, edit (`PATCH`), and delete (`DELETE`) expenses with creator/payer/Admin ownership guards
- [x] Split types: **Equal split** (with deterministic seed-rotated remainder distribution) and **Exact amounts**
- [x] Late-joiner and early-leaver automatic exclusion with optional Trip Admin override
- [x] Fixed/advance cost flag (`isFixedCost`)
- [x] Optimistic concurrency (`expectedVersion` checks on stops, members, and expenses returning `HTTP 409` on simultaneous edits without discarding unsaved form input)

### Live Balances & End-of-Trip Analysis
- [x] Running net balance (`Paid`, `Consumed`, `Net`) per person at any point in the trip
- [x] Total trip cost, average per person, Paid vs. Consumed table
- [x] Category-wise breakdown chart, Day-wise spending trend chart, and Paid vs. Consumed comparison chart (Recharts)
- [x] Minimized settlement plan: minimum number of transfers (exact for groups up to 14 people, greedy above that)

### Frontend
- [x] Mobile-first responsive UI with Tailwind CSS v4
- [x] Loading, empty, warning, and conflict states

---

## ⭐ Extra Features (Working in the App)

| # | Feature | What it does | Where to find it |
|---|---|---|---|
| 1 | **"Why was I charged?" explainer** | Shows per expense whether each member was included or excluded, the exact split formula, and the plain-English reason (e.g., joined after or left before) | Expenses tab → `Why was I charged?` + filter pills |
| 2 | **UPI settlement links & QR** | Generates `upi://pay` deep links (`Pay <Name> ₹X`) and scannable QR codes for INR transfers, with inline UPI ID editing | Settle & Charts tab → Transfer row (`Pay` / `QR`) & Group tab |
| 3 | **Mark settlements as paid + Remaining tracker** | Live progress bar showing Paid vs. Remaining to Settle and settled date per transfer | Settle & Charts tab → `Settlement Progress` & `Mark Paid` |
| 4 | **Shareable WhatsApp summary & PDF export** | Copy formatted summary, open directly in WhatsApp, download `.txt`, or export a clean print-formatted PDF | Settle & Charts tab → `Copy Summary` / `WhatsApp` / `Export PDF` |
| 5 | **Activity log** | Chronological audit trail of trip creation, joins, route edits, expense changes (old → new), admin overrides, and settlements | Group tab → `Activity Log` |
| 6 | **Privacy-scoped Home trip list** | Home page lists only the Demo Trip plus trips the visitor has a valid session for | Home page (`/`) |
| 7 | **Interactive Route Map** | Leaflet + OpenStreetMap route view with color-coded leg polylines, mode icons at midpoints, Nominatim geocoding, and list fallback | Route tab → `Map` |
| 8 | **Percentage (%) & Weighted Shares splits** | Supports percentage splits (validated to sum to 100%) and arbitrary weight shares using deterministic largest-remainder `BigInt` rounding | Expenses tab → `Split Type` |

---

## 📸 Screenshots

> Place deployment screenshots under `docs/screenshots/` before final submission.

| Screen | Preview |
|---|---|
| Home & Demo Entry | `docs/screenshots/home.png` |
| Route Planner | `docs/screenshots/route.png` |
| Expenses & "Why was I charged?" | `docs/screenshots/expenses.png` |
| Settlement, UPI QR & Charts | `docs/screenshots/settlement.png` |

---

## 🛠 Tech Stack

| Layer | Technology | Why |
|---|---|---|
| Frontend & API | Next.js 15 (App Router) + React 19 + TypeScript | Unified SSR pages, client workspace, and dynamic REST API routes |
| Styling | Tailwind CSS v4 + Lucide React | Consistent responsive design system and travel-mode iconography |
| Database | Supabase PostgreSQL (`pg` pooler + SQL schema) | Relational ledger with row-level `SELECT ... FOR UPDATE` transactions |
| Auth & Sessions | Signed HMAC-SHA256 `HttpOnly` cookies + `scrypt` per-member passwords | Enforces Admin vs. Member roles and expense ownership without third-party lock-in |
| Validation | Zod | Strict runtime input validation on every API route |
| Charts | Recharts | Category-wise, day-wise, and paid-vs-consumed visualizations |
| Maps | Leaflet + OpenStreetMap + Nominatim | Free interactive route map with no API key required |
| UPI QR | `qrcode.react` | Client-side SVG QR rendering for `upi://pay` links |
| Testing | Vitest | Unit, property, leg-reconciliation, auth, and optional Postgres integration tests |
| Hosting | Vercel | Serverless Next.js deployment |

---

## 🏗 Architecture

```mermaid
flowchart LR
  Browser["Browser (React 19 / Next.js UI)"] -- "REST JSON + 3s version poll" --> API["Next.js App Router API Routes"]
  API --> Auth["Signed Cookie Sessions (lib/auth)"]
  API --> Val["Zod Validation (lib/validation.ts)"]
  API --> Money["Pure Money Engine (lib/money/*)"]
  API --> Legs["Pure Route Leg Engine (lib/route/legs.ts)"]
  API -- "BEGIN / SELECT FOR UPDATE / COMMIT" --> DB[("Supabase PostgreSQL")]
```

### Key Design Decisions
- **Isolated money engine (`lib/money/`):** Pure functions with zero database or UI imports.
- **Integer minor units:** All stored amounts and calculations use integer minor units (`paise`/`cents`), never floats. Restricted to 2-decimal currencies (`INR`, `USD`, `EUR`, `GBP`, `AED`, `THB`, `SGD`).
- **Transactional concurrency:** Mutations acquire a row lock (`SELECT ... FROM trips WHERE id = $1 FOR UPDATE`) inside a Postgres transaction and enforce `expectedVersion` checks.
- **No PII leakage:** `password_hash` never leaves the server; `GET /api/trips` only lists the demo trip plus trips present in the caller's signed session cookie.

---

## 🧮 How the Money Logic Works

### 1. Late Joiner and Early Leaver Rule
Each member stores trip-local calendar dates `joinedAt` (`YYYY-MM-DD`) and optional `leftAt` (`YYYY-MM-DD`).
- By default, a selected participant is eligible for an expense on `expenseDate` if and only if:
  `joinedAt <= expenseDate` **and** (`leftAt` is null **or** `expenseDate <= leftAt`).
- Members joining or leaving **exactly on** `expenseDate` are included for that day.
- Ineligible members are excluded automatically and explained in `"Why was I charged?"`.
- A **Trip Admin** may explicitly override eligibility (`overrideMemberIds`), which is logged in `activity_log`. Non-admins receive `HTTP 403` if they attempt an override.

### 2. Rounding (Splits Always Sum Exactly)
For an equal split of `totalMinor` integer minor units among `n` eligible participants:
```text
base        = floor(totalMinor / n)
remainder   = totalMinor % n
startOffset = hash(expenseId) % n
for k in 0 .. remainder - 1: participant[(startOffset + k) % n] receives (base + 1)
all other participants receive base
```
- **Example:** ₹1,000 (`100000` paise) split 3 ways (with default `seed = 0`): `33334 + 33333 + 33333 = 100000` paise.
- Rotating `startOffset` by a deterministic hash of `expenseId` ensures that over many expenses, remainder paise do not always land on the first person in the list.
- For **exact splits**, assigned non-negative integer shares must belong to eligible members and sum strictly to `amountMinor`.

### 3. Net Balance
For each member:
```text
netMinor = sum(paid expenses) - sum(assigned splits)
```
- `netMinor > 0` → the group owes this person.
- `netMinor < 0` → this person owes the group.
- If a payer is also in the split, their own share is subtracted from their paid total so they are never owed by themselves.
- Sum of `netMinor` across all members is always `0`.

### 4. Debt Simplification (Minimized Settlement)
- **Minimum number of transfers (exact for groups up to 14 people, greedy above that).**
- Zero-balance members are filtered out first.
- For `n <= 14` non-zero members, a bitmask dynamic program (`lib/money/settle.ts`) finds the maximum number of disjoint zero-sum subsets (`maxGroups`), guaranteeing the exact mathematical minimum of `n - maxGroups` transfers, and settles each subset independently.
- Above 14 non-zero members, greedy largest-debtor to largest-creditor matching is used.

### 5. Worked Example (Rajasthan Scenario)

| Expense | Paid by | Amount | Eligible Split Among |
|---|---|---|---|
| Jaipur Hotel Booking (Fixed, Day 1) | Aman | ₹9,000 | Aman, Riya, Karan |
| Jaipur Dinner (Day 2) | Riya | ₹2,400 | Aman, Riya, Karan |
| Pushkar Scooter Rental (Day 4) | Karan | ₹1,200 | Aman, Riya, Karan, Neha |

Neha joined on Day 4 (`2026-12-10`), so she is automatically excluded from Day 1 & Day 2 expenses.

| Person | Paid | Consumed | Net |
|---|---|---|---|
| Aman | ₹9,000 | ₹4,100 | +₹4,900 |
| Riya | ₹2,400 | ₹4,100 | −₹1,700 |
| Karan | ₹1,200 | ₹4,100 | −₹2,900 |
| Neha | ₹0 | ₹300 | −₹300 |

**Minimized Settlement (3 payments):** Karan pays Aman ₹2,900 · Riya pays Aman ₹1,700 · Neha pays Aman ₹300.

---

## 🧪 Edge Cases Handled (Section 5 Matrix)

| Scenario | Behaviour | Proving Test |
|---|---|---|
| Person joins mid-trip | Excluded from earlier expenses unless Admin overrides; join date recorded in trip timezone | [tests/money.test.ts](tests/money.test.ts) → `"excludes late joiners by default unless overridden by Admin"` |
| Person leaves early | Excluded from expenses dated after `leftAt` (included on `leftAt` itself) | [tests/money.test.ts](tests/money.test.ts) → `"excludes early leavers from expenses after their exit date"` & [tests/phase1.test.ts](tests/phase1.test.ts) → `"includes members joining or leaving exactly on the expense date"` |
| Expense split among only some people | Only selected eligible members receive shares | [tests/phase1.test.ts](tests/phase1.test.ts) → `"gives a clear error when exact split assigns non-zero share to an ineligible member"` |
| Same person pays and is in split | Own share is subtracted from paid total (not owed to self) | [tests/money.test.ts](tests/money.test.ts) → `"matches the Rajasthan worked example from README and PS"` & `"explains why each member was charged or excluded per expense"` |
| Amounts that don't divide evenly | Remainder paise distributed fairly so splits sum exactly to total | [tests/money.test.ts](tests/money.test.ts) → `"distributes remainder paise so equal splits sum exactly"` & [tests/phase1.test.ts](tests/phase1.test.ts) → `"rotates remainder paise fairly across seeded expenses"` |
| Circular debts (`A→B→C→A`) & optimal transfers | Collapsed & solved to true minimum transfers (`n - maxGroups` for `n <= 14`) | [tests/money.test.ts](tests/money.test.ts) → `"collapses circular debts (A -> B -> C -> A)"` & [tests/phase1.test.ts](tests/phase1.test.ts) → 2,000-trip property test |
| Two people editing at the same time | Postgres `FOR UPDATE` row lock + `expectedVersion` optimistic concurrency (`HTTP 409`) | [tests/db.test.ts](tests/db.test.ts) → `"enforces closed-trip 409, optimistic concurrency 409, expense editing, and privacy filtering"` |
| New stop inserted between two stops | Positions re-indexed, untouched leg IDs kept, new legs inherit spanned mode | [tests/legs.test.ts](tests/legs.test.ts) → `"inherits old A->B mode on both new legs when inserting in the middle and keeps untouched leg IDs"` |
| Travel mode changed between two stops | Validated via Zod and persisted on that leg for all members | [tests/phase1.test.ts](tests/phase1.test.ts) & [lib/store/db.ts](lib/store/db.ts) → `updateLegMode` |

---

## 💻 Setup and Installation (Localhost & Supabase)

Local runs use the **same Supabase PostgreSQL project** via `DATABASE_URL`.

### Prerequisites
- Node.js `>= 18`
- npm
- A free [Supabase](https://supabase.com) project (grab the **Transaction Pooler** connection string on port `6543`)

### Steps
```bash
# 1. Clone the repository
git clone https://github.com/princx0x/TripSplit.git
cd TripSplit

# 2. Install dependencies
npm install

# 3. Create your local environment file
cp .env.example .env.local
# Fill in DATABASE_URL and AUTH_SECRET (see Environment Variables below)

# 4. Initialize the database schema
#    Open Supabase Dashboard -> SQL Editor -> paste & run: supabase/schema.sql

# 5. Seed the pre-filled Rajasthan demo trip
npm run seed
# (or: npx tsx scripts/seed.ts)

# 6. Run unit tests
npm test

# 7. Start the localhost dev server
npm run dev
# -> http://localhost:3000
```

---

## 🔐 Environment Variables

Copy `.env.example` to `.env.local` (`.env.local` is gitignored — never commit real secrets).

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | **Yes** | Supabase PostgreSQL transaction pooler URI (port `6543`, `sslmode=require`) |
| `AUTH_SECRET` | **Yes** (prod) | Random string ≥ 32 chars used to sign `HttpOnly` session cookies (`openssl rand -hex 32`) |
| `TRIP_TIMEZONE` | Recommended | IANA timezone for trip-local join dates (defaults to `Asia/Kolkata`) |
| `NEXT_PUBLIC_APP_URL` | Recommended | Base URL used for invite links (`http://localhost:3000` locally, Vercel URL in prod) |
| `GEMINI_API_KEY` | Optional | Reserved for optional stop suggestions; app works completely without it |

---

## ✔ Running Tests

```bash
# Run all deterministic unit, leg, auth, validation, and 2,000-trip property tests
npm test

# Optional: run Postgres integration tests against a throwaway schema/database
TEST_DATABASE_URL="postgresql://..." npm run test:db
```

---

## 📁 Project Structure

```text
TripSplit/
├── app/
│   ├── api/
│   │   ├── health/route.ts               # DB health check (select 1)
│   │   └── trips/                        # Trips, auth, join, members, stops, legs, expenses, settlements, version
│   ├── join/[code]/page.tsx              # Shareable invite join page
│   ├── trip/[id]/page.tsx                # Collaborative trip workspace
│   ├── error.tsx                         # Friendly error boundary (e.g. DB unreachable)
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx                          # Home page (session-scoped trip list + demo CTA)
├── components/
│   ├── ExpensesTab.tsx                   # Add/Edit/Delete expenses, "Why was I charged?" explainer
│   ├── HomeClient.tsx                    # Hero, demo card, join box, trip creation
│   ├── MembersTab.tsx                    # Invite link, Admin join/exit controls, UPI editor, activity log
│   ├── RouteTab.tsx                      # Multi-stop editor, mid-route insertion, travel modes
│   ├── SettlementTab.tsx                 # Remaining progress, UPI links/QR, WhatsApp/PDF export, Recharts
│   └── TripWorkspace.tsx                 # Header, 1-click demo switcher, sign-in modal, 3s version sync
├── lib/
│   ├── auth/                             # scrypt password hashing, HMAC session cookies, error/rate-limit helpers
│   ├── money/                            # Pure deterministic split, explain, UPI, and optimal DP settlement engine
│   ├── route/legs.ts                     # Pure stop-leg reconciliation preserving IDs and travel modes
│   ├── store/                            # Postgres pool singleton, transactional queries, demo seed data
│   ├── env.ts                            # Runtime environment validation
│   ├── time.ts                           # Timezone-aware calendar date helper
│   └── validation.ts                     # Zod schemas for all API inputs
├── scripts/seed.ts                       # Idempotent Supabase demo trip seeder
├── supabase/schema.sql                   # PostgreSQL schema
├── tests/                                # Vitest suite (money, legs, auth, phase1 property tests, db)
├── .env.example
└── README.md
```

---

## 🤖 AI Usage and Declarations

- **AI coding assistants used:** Antigravity (Google DeepMind) for scaffolding, refactoring, UI components, database integration, and test generation.
- **Human-reviewed:** All money-engine logic (`lib/money/`) and route-leg logic (`lib/route/legs.ts`) were verified against hand-calculated examples, counterexamples, and 2,000+ randomized property tests.
- **No LLM in the money path:** All splits, eligibility checks, net balances, and optimal settlements are computed strictly by deterministic TypeScript code.
- **Open-source libraries used:** Next.js 15, React 19, TypeScript, Tailwind CSS v4, Lucide React, Recharts, Zod, `pg`, `qrcode.react`, Vitest, `tsx`.
- **Code written during the event window:** Built during the GDG IIT Patna × Hack2Skill event window (7 Dec 2026 – 8 Dec 2026).

---

## ⚠️ Known Limitations

- Multi-user sync uses visibility-aware 3-second HTTP polling (`/api/trips/[id]/version`) rather than WebSockets for full compatibility with Vercel serverless functions.
- Supported currencies are limited to 2-decimal currencies (`INR`, `USD`, `EUR`, `GBP`, `AED`, `THB`, `SGD`) so minor-unit integer arithmetic remains uniform.

---

## 🙌 Acknowledgements

Built for **GDG IIT Patna × Hack2Skill** — Problem Statement 1: TripSplit.
