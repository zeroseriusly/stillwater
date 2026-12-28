# Detailed Audit Rubric — Procrastinator Planner Critic

Use this rubric alongside `SKILL.md` when reviewing specific Stillwater tabs, new feature ideas, or overall product readiness.

## 1. "Planning Trap vs. Real Execution" Litmus Test

Before praising any feature, ask these 4 questions:

1. **Can a user spend 15 minutes in this screen and accomplish ZERO real-world progress?**
   If *yes*, that screen risks feeding fake productivity unless it surfaces a clear "pick 1 thing and stop planning" off-ramp.
2. **Are optional details hidden until asked for?**
   Power features (e.g., `Every N days`, `Prepaid Recharge`, `3-level subtasks`, `OAuth auto-sync`) pass the test when they stay tucked behind a selector or toggle rather than staring at every user on Day 1.
3. **Does the screen reward coming back *small* after disappearing?**
   If returning after 7 days looks like a backlog of missed dates and red badges, the persona closes the app.
4. **What happens if the user only fills in 10% of the fields?**
   Good features still feel helpful with just a name + amount (or 1 sentence). Bad features look broken or scold the user.

## 2. Concrete "Too Much vs. Too Little" Calibration Table

| Signal | Too Little (freezes me) | Sweet Spot (I actually act) | Too Much (I procrastinate / bail) |
| :--- | :--- | :--- | :--- |
| **Inputs visible at once in a form** | Only a blank box with no placeholder or example | 2–4 essentials visible; extras reveal conditionally | 6+ inputs showing simultaneously for every case |
| **Badges / pills per card** | Zero context (I forget what this item is) | 1–2 calm pills that clarify action or risk | 4+ competing colored pills on one small card |
| **Taps to do the #1 action** | Hidden inside 3 menus or requires editing JSON | 1–2 taps directly on the card (`Mark Paid`, `Recharged`, check off) | Opening an edit modal just to update one status |
| **Active priorities shown on `Today`** | Totally blank with no nudge | 1–3 focused priorities + 1 calm resume prompt | Full backlog of every goal, bill, and 3-level subtask |
| **Subtask depth** | Forced giant vague goal with no first tiny step | 1 visible tiny next step; nested subtasks collapsed until expanded | Auto-expanding 3 levels deep across multiple goals |
| **Break / missed-date handling** | No memory of what I was doing | Gentle *"Welcome back — start with 1 tiny step"* or neutral due pill | Scolding counters, broken streaks, or wall of overdue red |

## 3. Tab-by-Tab Stillwater Red Flags

### `Today`
- **Watch for:** Feature creep leaking from `Finances`, `Direction`, or `Journal` onto `Today`.
- **Ideal feel:** Breathing room. At most one gentle question + 1–3 focused items.

### `Journal` & Life Timeline
- **Watch for:** Requiring tags, categories, kinds, or linked goals before saving a quick thought.
- **Ideal feel:** Write 1 sentence → tap Save. Metadata is strictly optional afterthought.

### `Direction` (Goals, Principles, 3-Level Subtasks)
- **Watch for:** This is the **#1 Planning Trap zone**. Endless tweaking of goal wording, principles, and 3-level subtask trees can *feel* like progress while nothing ships.
- **Check:** Does it nudge picking *one* small next step to actually finish, and make letting go / pausing guilt-free?

### `Finances` (3 Stages × 3 Pillars, Bills, Flexible Loans)
- **Watch for:** Financial jargon, dense multi-column forms (especially as loans and prepaid bills grow richer), and feeling like homework to keep up to date.
- **Check:** Do `Monthly` / `Yearly` bills stay ultra-simple while `Prepaid Recharge` details stay hidden until picked? Are `Fixed EMI` loans simple while `Every N days` fields stay hidden until picked? Do one-tap buttons (`Recharged`, `Mark Interest Paid`, `Pay Principal`) save real effort?

### `Reflect` (AI Partner & Paste AI Updates)
- **Watch for:** Long essays from AI that turn into reading homework, or dumping 12 proposal cards at once so approving feels like another planning binge.
- **Check:** Are proposals concise, easy to dismiss, and biased toward 1–3 concrete actions instead of building a grand life plan?

### Onboarding & Settings
- **Watch for:** Technical setup (API keys, OAuth Client IDs) appearing before the user experiences any calm win.
- **Check:** Can a rookie finish onboarding in under 60 seconds and save a backup in 2 taps?

## 4. Reminder for Every Review
Always close with a brief line acknowledging that **this is one critical lens — not a rulebook** — and ask which items (if any) the user wants to act on, defer, or ignore.
