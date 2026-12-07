<div align="center">

# 🧭 TripSplit

**Plan multi-stop group trips together, track expenses as you go, and settle up fairly with the fewest possible payments.**

Built for the **GDG IIT Patna × Hack2Skill** hackathon — Problem Statement: **TripSplit** (V0.1 Localhost Prototype).

</div>

---

## 🔑 Quick Access for Evaluators

| Item | Details |
|---|---|
| **Local URL** | `http://localhost:3000` (run `npm run dev`) |
| **Pre-filled Demo Trip** | Click **"Try the Demo Trip (Rajasthan)"** on the home page (no signup needed), or use join code `DEMO123` |
| **Multi-user Persona Switcher** | Use **"Acting as"** in the trip header to switch between `Aman (admin)`, `Riya (member)`, `Karan (member)`, and `Neha (member)` |
| **Reset Demo Data** | Click **"Reset Demo"** in the trip header to restore the original Rajasthan scenario |

The demo trip reproduces the sample scenario from the problem statement: **Delhi → Jaipur → Ajmer → Pushkar → Udaipur**, with **Aman**, **Riya**, **Karan**, and Day-4 late joiner **Neha**.

---

## 📖 Table of Contents

- [Overview](#-overview)
- [Features](#-features)
- [Extra Features (Working in V0.1)](#-extra-features-working-in-v01)
- [Tech Stack](#-tech-stack)
- [Architecture](#-architecture)
- [How the Money Logic Works](#-how-the-money-logic-works)
- [Edge Cases Handled](#-edge-cases-handled)
- [Setup and Installation](#-setup-and-installation)
- [Environment Variables](#-environment-variables)
- [Running Tests](#-running-tests)
- [Project Structure](#-project-structure)
- [AI Usage and Declarations](#-ai-usage-and-declarations)
- [Known Limitations](#-known-limitations)
- [Acknowledgements](#-acknowledgements)

---

## 🎯 Overview

Group trips are fun to plan and painful to settle. Plans live in chat groups, costs live in someone's notes app, and one person ends up spending hours working out who owes whom.

**TripSplit** is a collaborative web app where a group can:

1. **Plan** a route with any number of intermediate stops and a travel mode for every leg.
2. **Collaborate** across members, including friends who join mid-trip or leave early.
3. **Track** shared expenses as the trip happens with automatic eligibility and exact rounding.
4. **Settle** at the end with interactive spending charts and a minimized set of transfers.

All money calculations are deterministic TypeScript pure functions with unit tests. No LLM is ever involved in calculating money.

---

## ✅ Features

### Trip and Group Management
- [x] Create a trip with name, origin, destination, start/end dates, base currency (`INR`, `USD`, `EUR`), and initial travel mode
- [x] Invite others via shareable link (`/join/[code]`) and 6-character join code
- [x] Join an ongoing trip at any time with join date recorded (`joinedAt`)
- [x] Mark a member as left/inactive from a given date (`leftAt`) or reactivate them
- [x] Roles: **Trip Admin** (manages member roles, exit dates, expense overrides, and trip closing/reopening) and **Member**
- [x] Multi-user sync via automatic 4-second polling and version checks across browser tabs

### Route Planning
- [x] Origin, destination, and unlimited intermediate stops
- [x] Add, edit, remove (minimum 2 stops preserved), reorder (move up/down), and insert stops mid-route between any two existing stops
- [x] Travel mode per consecutive leg: `car` (Car / Cab), `bus`, `train`, `flight`, `bike` (Bike / Scooter), `walking`
- [x] Per-stop arrival/departure date-time, duration of stay, and notes
- [x] Route and leg modes shared across the group

### Expense Tracking
- [x] Title, amount, category (`stay`, `food`, `transport`, `activities`, `shopping`, `other`), date, payer, and participant selection
- [x] Split types: **Equal split** among selected eligible people and **Exact amounts** per person
- [x] Automatic **late-joiner** and **early-leaver** eligibility enforcement with optional **Admin override**
- [x] Fixed/advance cost flag (`isFixedCost`) for bookings like hotels or tickets
- [x] Exact integer rounding in minor units so splits always sum exactly to the expense total

### Live Balances & End-of-Trip Analysis
- [x] Running net balance per person (`Paid`, `Consumed`, `Net`) on the Overview tab
- [x] Close & Settle workflow (Admin can close/reopen the trip)
- [x] Total trip cost, average per person, and Paid vs. Consumed table
- [x] Category-wise breakdown chart, Day-wise spending trend chart, and Paid vs. Consumed comparison chart (Recharts)
- [x] Minimized settlement plan via greedy debt simplification (at most `n - 1` payments)

### Frontend
- [x] Mobile-first responsive UI built with Tailwind CSS
- [x] Empty, loading, and validation error states

---

## ⭐ Extra Features (Working in V0.1)

| # | Feature | What it does | Where to find it |
|---|---|---|---|
| 1 | **"Why was I charged?" explainer** | Shows per expense whether each member was included or excluded and why (e.g., joined after, left before, not selected, or Admin override) | Expenses tab → `Split info` |
| 2 | **Mark settlements as paid** | Toggle each minimized settlement transfer between pending and paid with live persistence | Settle & Charts tab → `Mark Paid` |
| 3 | **Activity log** | Chronological audit log showing who added/edited stops, members, expenses, overrides, and settlements | Group tab → `Activity Log` |
| 4 | **WhatsApp-ready summary copy** | Copies a formatted route, total spend, and minimized settlement plan to clipboard | Settle & Charts tab → `Copy WhatsApp Summary` |
| 5 | **Multi-user persona switcher** | Switch active trip member in-app (persisted per tab in `localStorage`) for instant collaborative testing | Trip Header → `Acting as` |

---

## 🛠 Tech Stack

| Layer | Technology | Why |
|---|---|---|
| Frontend & API | Next.js 15 (App Router) + React 19 + TypeScript | Unified SSR pages, client workspace, and REST API routes |
| Styling | Tailwind CSS v4 + Lucide React | Responsive mobile-first UI and crisp travel/mode icons |
| Local Persistence (V0.1) | File-backed JSON store (`data/tripsplit.json`) with serialized write lock | Zero-config localhost persistence with atomic writes and versioned polling |
| Charts | Recharts | Interactive category-wise, day-wise, and paid-vs-consumed charts |
| Testing | Vitest | Fast unit tests for the isolated deterministic money engine |

---

## 🏗 Architecture

```
Browser (React 19 / Next.js App Router)
  │  4s versioned polling + REST JSON calls
  ▼
Next.js API Routes (app/api/trips/**)
  ├──► lib/money/   (Pure deterministic split, eligibility, balance & settlement engine)
  └──► lib/store/   (Serialized write-lock JSON store at data/tripsplit.json + Rajasthan seed)
```

### Key Design Decisions
- **Isolated money engine (`lib/money/`):** Pure TypeScript functions with zero database or UI imports, making every calculation deterministic and directly unit-testable.
- **Integer minor units:** Amounts are stored and computed in integer minor units (`paise` / `cents`), never floating-point numbers.
- **Auditable derived balances:** Individual per-member splits are stored per expense (`splits`), and net balances/settlements are always derived from the ledger.
- **Calendar-day + timestamp eligibility:** `joinedAt` and `leftAt` drive automatic participant inclusion/exclusion rules.

### Data Model Summary

| Collection | Key Fields |
|---|---|
| `trips` | `id`, `name`, `origin`, `destination`, `startDate`, `endDate`, `currency`, `joinCode`, `status`, `version` |
| `members` | `id`, `tripId`, `displayName`, `role` (`admin`/`member`), `joinedAt`, `leftAt` |
| `stops` | `id`, `tripId`, `position`, `name`, `arrivalAt`, `departureAt`, `stayDuration`, `notes` |
| `legs` | `id`, `tripId`, `fromStopId`, `toStopId`, `mode` |
| `expenses` | `id`, `tripId`, `title`, `amountMinor`, `category`, `expenseDate`, `paidBy`, `splitType`, `isFixedCost`, `splits` |
| `settlementPayments` | `id`, `tripId`, `fromMemberId`, `toMemberId`, `amountMinor`, `isPaid`, `paidAt` |
| `activityLog` | `id`, `tripId`, `actorName`, `action`, `detail`, `createdAt` |

---

## 🧮 How the Money Logic Works

### 1. Late Joiner and Early Leaver Rule
Each member has `joinedAt` and optional `leftAt`. When computing splits for an expense on `expenseDate`:
- By default, a selected member is eligible only if `joinedAt <= expenseDate` and (`leftAt` is null or `expenseDate <= leftAt`).
- Ineligible members are excluded automatically and marked with the reason (`joined_after` or `left_before`).
- A Trip Admin can explicitly override and include an ineligible member (`admin_override`), which is recorded in the activity log.

### 2. Exact Integer Rounding
Amounts are integers in minor units (`paise`). For an equal split among `n` eligible participants:
```text
base      = floor(totalMinor / n)
remainder = totalMinor % n
first `remainder` participants get (base + 1), the rest get `base`
```
Example: `₹1,000` (`100000` paise) among 3 people → `33334 + 33333 + 33333 = 100000`.

For `exact` splits, entered per-person minor amounts must be non-negative integers that sum exactly to `amountMinor`, or saving is blocked.

### 3. Net Balance
For each member:
```text
netMinor = totalPaidMinor - totalConsumedMinor
```
- `netMinor > 0` → the group owes this person.
- `netMinor < 0` → this person owes the group.
- If the payer is also in the split, their own share is included in `totalConsumedMinor`, so they are never owed by themselves.
- Sum of `netMinor` across all members always equals `0`.

### 4. Debt Simplification (Minimized Settlement)
1. Compute `netMinor` for every member.
2. Partition into creditors (`netMinor > 0`) and debtors (`netMinor < 0`).
3. Repeatedly match the largest debtor with the largest creditor, transfer `min(debt, credit)`, and update both balances until all are zero.

This collapses circular debts (`A → B → C → A`) and produces at most `n - 1` payments.

### 5. Worked Example (Rajasthan Scenario)

| Expense | Paid by | Amount | Split among |
|---|---|---|---|
| Jaipur Hotel Booking (Fixed, Day 1) | Aman | ₹9,000 | Aman, Riya, Karan |
| Jaipur Dinner (Day 2) | Riya | ₹2,400 | Aman, Riya, Karan |
| Pushkar Scooter Rental (Day 4) | Karan | ₹1,200 | Aman, Riya, Karan, Neha |

Neha joined on Day 4 (`2026-12-10`), so she is automatically excluded from the Day 1 hotel and Day 2 dinner.

| Person | Paid | Consumed | Net |
|---|---|---|---|
| Aman | ₹9,000 | ₹4,100 | +₹4,900 |
| Riya | ₹2,400 | ₹4,100 | −₹1,700 |
| Karan | ₹1,200 | ₹4,100 | −₹2,900 |
| Neha | ₹0 | ₹300 | −₹300 |

**Minimized Settlement:** Karan pays Aman ₹2,900 · Riya pays Aman ₹1,700 · Neha pays Aman ₹300 (3 payments).

---

## 🧪 Edge Cases Handled

| Scenario | Behaviour | Verification |
|---|---|---|
| Person joins mid-trip | Excluded from earlier expenses unless Admin explicitly overrides | `tests/money.test.ts` → `"excludes late joiners by default unless overridden by Admin"` |
| Person leaves early | Excluded from expenses dated after `leftAt` | `tests/money.test.ts` → `"excludes early leavers from expenses after their exit date"` |
| Expense split among subset | Only selected eligible participants receive shares | `lib/money/split.ts` → `evaluateMemberEligibility` |
| Payer is also in the split | Own share reduces net credit instead of owing themselves | `tests/money.test.ts` → `"matches the Rajasthan worked example from README and PS"` |
| Amounts that don't divide evenly | Remainder paise distributed across first `r` participants | `tests/money.test.ts` → `"distributes remainder paise so equal splits sum exactly"` |
| Exact split mismatch | Blocks saving if sum ≠ total | `tests/money.test.ts` → `"handles exact splits and rejects mismatched totals"` |
| Circular debts (`A→B→C→A`) | Collapsed to zero transfers in settlement | `tests/money.test.ts` → `"collapses circular debts (A -> B -> C -> A)"` |
| Concurrent edits | Serialized write-lock queue + atomic rename + `version` polling | `lib/store/db.ts` → `withLock` |
| Mid-route stop insertion | Positions re-indexed and adjacent legs rebuilt cleanly | `lib/store/db.ts` → `addStop` & `rebuildLegsForStops` |
| Travel mode change on a leg | Saved per `(fromStopId, toStopId)` leg and synced | `lib/store/db.ts` → `updateLegMode` |

---

## 💻 Setup and Installation

### Prerequisites
- Node.js `>= 18`
- npm

### Steps
```bash
# 1. Clone the repository
git clone https://github.com/princx0x/TripSplit.git
cd TripSplit

# 2. Install dependencies
npm install

# 3. (Optional) Copy environment template for future cloud keys
cp .env.example .env.local

# 4. Run unit tests
npm test

# 5. Start the localhost dev server
npm run dev
# → http://localhost:3000
```

---

## 🔐 Environment Variables

`.env.example` documents planned environment variables for upcoming Supabase/LLM integration. **V0.1 runs out of the box on localhost with no environment variables required.**

| Variable | Status in V0.1 | Description |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Optional (future) | Supabase project URL for cloud persistence |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Optional (future) | Supabase public anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional (future) | Server-only Supabase service role key |
| `LLM_API_KEY` | Optional (future) | Optional LLM key for future stop suggestions |
| `NEXT_PUBLIC_APP_URL` | Optional | Base URL (defaults to `http://localhost:3000`) |

---

## ✔ Running Tests

```bash
npm test
```

Runs `vitest run` over `tests/money.test.ts` covering equal/exact splits, remainder rounding, late joiners, Admin overrides, early leavers, circular debts, and the Rajasthan worked example.

---

## 📁 Project Structure

```text
TripSplit/
├── app/
│   ├── api/trips/          # REST API endpoints (trips, join, members, stops, legs, expenses, settlements)
│   ├── join/[code]/        # Join trip via shareable invite link
│   ├── trip/[id]/          # Trip workspace route
│   ├── globals.css
│   ├── layout.tsx
│   └── page.tsx            # Home landing page
├── components/
│   ├── ExpensesTab.tsx     # Expense entry, late-joiner enforcement, "Why was I charged?" breakdown
│   ├── HomeClient.tsx      # Demo CTA, join-by-code, create trip form
│   ├── MembersTab.tsx      # Invite link, roles, early-leaver controls, activity log
│   ├── RouteTab.tsx        # Multi-stop editor, mid-route insertion, travel modes
│   ├── SettlementTab.tsx   # Minimized transfers, Mark Paid, Recharts analytics
│   └── TripWorkspace.tsx   # Workspace shell, persona switcher, 4s polling sync
├── lib/
│   ├── money/              # Pure deterministic money engine (types, split, settle)
│   └── store/              # Local JSON persistence (db.ts, seed.ts, types.ts)
├── tests/
│   └── money.test.ts       # Unit tests for lib/money
├── .env.example
├── next.config.mjs
├── vitest.config.mts
└── README.md
```

---

## 🤖 AI Usage and Declarations

- **AI coding assistant used:** Antigravity (AI coding assistant) used for project scaffolding, UI components, API routes, and unit test generation.
- **Human-reviewed:** All money-engine logic (`lib/money/`) was verified against hand-calculated examples and deterministic unit tests.
- **No LLM in the money path:** All splits, balances, eligibility checks, and debt simplifications are executed strictly by deterministic TypeScript code.
- **Open-source libraries used:** Next.js 15, React 19, TypeScript, Tailwind CSS v4, Lucide React, Recharts, Vitest.
- **Code written during the event window:** Built starting 7 Dec 2026 during the GDG IIT Patna × Hack2Skill hackathon window.

---

## ⚠️ Known Limitations (V0.1)

- **Local persistence only:** V0.1 stores trip data locally in `data/tripsplit.json` (gitignored) rather than a cloud database; Supabase migration and public Vercel deployment are planned for the next iteration.
- **Polling sync:** Multi-tab sync currently uses 4-second HTTP polling instead of WebSockets/Realtime.
- **Persona switcher instead of authentication:** Users select or join as a member name without password/OAuth login so evaluators can test multi-user workflows immediately on localhost.

---

## 🙌 Acknowledgements

Built for **GDG IIT Patna × Hack2Skill** — Problem Statement 1: TripSplit.
