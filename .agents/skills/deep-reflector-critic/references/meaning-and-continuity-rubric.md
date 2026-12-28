# Meaning & Continuity Rubric — Deep Reflector Critic

Use this rubric alongside `SKILL.md` when evaluating whether Stillwater delivers lasting wisdom and self-awareness across months and years.

## 1. The 90-Day & 1-Year Continuity Litmus Test

Before calling a feature "deep enough," ask these 4 questions:

1. **If I return after 90 days, can I actually *see* how I changed?**
   Not just a count of tasks completed — can I see which Principles shifted, which Goals I wisely let go, what stressed me out, and how my money stability moved?
2. **When I face a hard decision, does the app help me remember my *own* past wisdom?**
   Can I easily check relevant lessons, past decisions, and active Principles without digging through 200 entries?
3. **Does editing preserve the *story* of my thinking?**
   Silent typo fixes are good; *revising a belief* or *changing a goal's status* should leave a respectful trace of *why*.
4. **Does AI use my real history instead of sounding like a fortune cookie?**
   Check `contextBuilder.ts` and `ReflectPage.tsx`: does the AI actually reference my real Principles, neglected goals, recent struggles, and financial picture?

## 2. Tab-by-Tab Depth Checklist

### `Journal` & `Life Timeline`
- **Look for:** Does `Life Timeline` weave together **entries, milestones, principle revisions, goal status changes, net-worth snapshots, and major financial decisions** into a single readable story?
- **Watch for:** An "entry graveyard" where struggles/lessons saved months ago are never gently resurfaced (e.g., *"A lesson from 3 months ago"* or period synthesis).

### `Direction` (Principles & Goal Evolution)
- **Look for:** Are **Principles** genuinely living beliefs (`active` / `questioning` / `retired`) with revision history showing *before → after → why*?
- **Watch for:** Goals being *too* disconnected from Principles (`linkedPrincipleIds` exists in data — is it actually visible and usable in the UI so users see *which Principle* a goal serves?).

### `Reflect` (AI Partner & Proposals)
- **Look for:** Clear tone differences (`Adaptive`, `Mentor`, `Analyst`, `Thinking Partner`, `Planner`) and strong grounding in the user's real history.
- **Watch for:** Does the prompt nudge the AI to **separate facts from assumptions**, **notice drift or contradictions**, and **ask 1 honest question** instead of writing long lectures? Can users turn a meaningful reflection insight straight into a saved **Principle**, **Lesson**, or **Goal Status Change**?

### `Today` (Anchor Principle & Drift Check-in)
- **Look for:** Does the **Anchor Principle** stay fresh (or rotate thoughtfully) rather than showing the exact same sentence forever?
- **Watch for:** Does the **Gentle check-in** for neglected goals invite genuine discernment (*resume, simplify, pause, or let go*) rather than nagging?

### `Finances` (Meaning Over Spreadsheets)
- **Look for:** Connections between money and life values — `Money pulse`, `Major Financial Decisions Log` (with assumptions + outcomes), and Freedom Runway tied to life choices.
- **Watch for:** Pure mechanics crowding out *reflection* on what money is actually buying (peace of mind, freedom, time).

## 3. Balancing the 3-Persona Panel
- When a Deep Reflector idea adds **1 quiet link or resurfacing prompt**, check it lightly against `procrastinator-planner-critic` (does it stay collapsed/calm?) and `first-time-stranger-critic` (is the wording plain human English?).
- Close every audit reminding the user that **this is strictly one thoughtful lens** — final say is always theirs.
