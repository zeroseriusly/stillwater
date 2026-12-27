# Stillwater

> *Never lose sight of the life you're trying to build. Remember what you've learned. Question what you believe. Recognize when you're drifting. Learn from your mistakes. And whenever you lose your way, find your way back.*

**Stillwater** is a calm, private, local-first life reflection and financial readiness app built for **Android, iPhone, and desktop** — designed to run for **$0**.

**Live app:** [https://zeroseriusly.github.io/stillwater/](https://zeroseriusly.github.io/stillwater/) *(installable on your phone home screen)*

It is intentionally **not** a gamified habit tracker. There are no streaks, scores, push-notification guilt loops, or daily coffee-level expense forms. Breaks are treated as normal life, and returning always feels like picking up a quiet conversation.

---

## Key Features

### 1. Today — Calm Overview & "Resume Where I Left Off"
- Personalized time-of-day greeting and a single **Quick Capture** box.
- Up to **3 Current Focus** goals connected to *why* they matter.
- **Welcome Back** card that automatically appears after a break (3+ days by default, adjustable) to summarize where you left off without dumping overdue tasks.
- At most **one gentle check-in** if an active goal has gone quiet for a while.

### 2. Journal & Life Timeline
- Freeform notes with optional labels (*Thought, Decision, Lesson, Struggle, Experience, Recalibration*), life-area/goal links, tags, and milestone stars.
- **Life Timeline** automatically weaves together your evolving principle revisions, goal shifts, net worth snapshots, financial decisions, and key memories by month.

### 3. Direction — Goals, Evolving Principles & Life Areas
- **Goals** linked to purpose, preserving *why* goals are paused, completed, or let go.
- **Principles** with **immutable revision history** — when your beliefs evolve, Stillwater preserves what you used to believe and why it changed.
- **6 starter Life Areas** you can rename, add, customize, or archive anytime.

### 4. Finances — 3 Stages × 3 Pillars (*Abled · Safe · Successful*)
Instead of separating money fundamentals into disconnected levels, **every stage builds all three pillars together** and takes each one further:

- **Stage 1 · Foundation:** Monthly Cash Flow & Pulse, Quiet Leaks (recurring bills & subscriptions), Debt Triage (editable `>17% APR` toxic debt cutoff), 1-month starter safety cushion, and early momentum.
- **Stage 2 · Stability:** Full Emergency Fortress (default 6 months), Avalanche vs. Snowball debt payoff planner, Protection Shield checklist (health insurance, pure term life, nominees, emergency docs), Net Worth Snapshots, and first growth account.
- **Stage 3 · Mastery:** Target vs. Actual Asset Allocation rebalancing, Core vs. Satellite risk split, Freedom Runway & FI Horizon (`25×` / `28×` / `33×`), and Major Financial Decisions log.

Includes selectable currency (`INR`, `USD`, `EUR`, `GBP`, `AUD`, `CAD`, `SGD`, `AED`, `JPY`), calm stage locking with a quiet *"I already track this"* override, and zero daily expense logging.

### 5. Reflect — AI Thinking Partner (Suggestion-First)
- Works **inside the app** with your own free **Google Gemini API key** (stored strictly on your device — never exported or synced), **or outside** with ChatGPT / Gemini / Claude via **Copy Context** and **Paste AI Updates**.
- Modes: **Adaptive**, **Mentor**, **Analyst**, **Thinking Partner**, and **Planning Assistant**.
- AI never overwrites your data silently — every suggested update (goals, tasks, principles, life areas, cash flow, bills, debts, protection shield, accounts, decisions) appears as a clean **Approve / Dismiss** card (plus **Approve all**).

### 6. Let's Start — Light First-Time Setup
- **2-minute 4-step guided setup** (every step optional & skippable), **or**
- **Set up by talking to AI** (a calm 5-question starter interview you paste back into Stillwater), **or**
- Sample data / blank slate options.

### 7. Privacy & $0 Local-First Architecture
- All data lives locally in your browser/phone via **IndexedDB**.
- **Zero servers, zero tracking, zero ads.**
- Portable `.json` backup/restore (with Android native Share sheet integration) and optional private **Google Drive `appDataFolder`** sync.

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite
- **Storage:** IndexedDB (`idb`) + optional Google Drive `appDataFolder` OAuth
- **Android App:** Capacitor 6 (standalone APK, custom launcher icons, `INTERNET` permission only)
- **Tests:** Vitest + `fake-indexeddb` + jsdom
- **Hosting:** Static build (`base: './'`) compatible with GitHub Pages, Cloudflare Pages, or Netlify for **$0**

---

## Quick Start

```bash
# Install dependencies
npm install

# Run locally in your browser
npm run dev

# Run unit tests
npm test

# Build production bundle
npm run build

# Sync web build into the Capacitor Android project
npm run android:sync

# Share a built Stillwater.apk over your local Wi-Fi
npm run apk:share
```

For beginner-friendly instructions (Android APK install, free Gemini key, free hosting, and optional Google Drive sync), see **[SETUP_GUIDE.md](./SETUP_GUIDE.md)**.

---

## Educational Disclaimer

Stillwater's Finances section and AI prompts provide structured educational tools for self-reflection and personal planning—not licensed financial, tax, or legal advice.

## License

MIT License — see [LICENSE](./LICENSE).
