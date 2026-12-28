/**
 * Shared instructions teaching both built-in Gemini and external AIs
 * (ChatGPT, Claude, Gemini web) how to return importable Stillwater updates.
 */
export const PROPOSAL_FORMAT_INSTRUCTIONS = `Structured updates for Stillwater (include ONLY when concrete changes would help the user):
If you want to suggest saving a life area, goal (with optional tasks/next steps), task on an existing goal, goal status change, principle, principle revision, journal note/lesson, OR finance update (cash flow, asset account, debt, recurring bill, or financial decision), append ONE fenced code block at the very end of your reply formatted exactly like this:

\`\`\`stillwater-proposals
[
  {
    "type": "create_goal",
    "summary": "Create goal 'Build a calm morning routine' with 2 steps",
    "payload": {
      "title": "Build a calm morning routine",
      "why": "Start the day intentionally instead of reacting to messages.",
      "lifeAreaName": "Health & Energy",
      "focused": true,
      "steps": [
        "Keep phone away from bed for 20 minutes after waking",
        "Drink water and write one sentence about the day"
      ]
    }
  }
]
\`\`\`

Supported types and payloads:
- "create_life_area": { "name": "...", "description": "...", "color": "#4F6D5A" }
- "create_goal": { "title": "...", "why": "...", "lifeAreaName": "...", "focused": false, "steps": ["Level 1 task", { "text": "Level 1 task", "subtasks": [{ "text": "Level 2 subtask", "subtasks": ["Level 3 sub-subtask"] }] }] } (tasks support up to 3 levels deep)
- "add_goal_step": { "goalId": "...", "goalTitle": "...", "parentStepId": "...", "parentStepText": "...", "text": "...", "subtasks": [...] } (omit parentStepId/parentStepText for a top-level task; max 3 levels deep)
- "update_goal_status": { "goalId": "...", "goalTitle": "...", "status": "active|paused|completed|let_go", "note": "..." }
- "create_principle": { "statement": "...", "context": "...", "lifeAreaName": "...", "status": "active|questioning" }
- "revise_principle": { "principleId": "...", "currentStatement": "...", "statement": "...", "reason": "...", "status": "active|questioning|retired" }
- "create_journal_entry": { "text": "...", "kind": "lesson|decision|thought|struggle|experience|recalibration", "lifeAreaName": "...", "isMilestone": false }
- "update_finance_cashflow": { "monthlyIncome": 50000, "monthlyNeeds": 25000, "monthlyWants": 10000, "emergencyFundCurrent": 80000, "emergencyFundTargetMonths": 6, "toxicAprThreshold": 17, "noDebtsConfirmed": false, "moneyPulseNote": "..." } (all fields optional; include only fields mentioned)
- "update_protection_shield": { "healthInsurance": true, "termLifeStatus": "covered|no_dependents|needed", "nomineesUpdated": true, "emergencyDocsReady": false } (all fields optional)
- "add_finance_account": { "name": "...", "category": "cash|fixed_deposit|index_funds|stocks|real_estate|business|other", "balance": 50000, "isEmergencyFund": false }
- "add_finance_debt": { "name": "...", "balance": 20000, "monthlyPayment": 2500, "interestRate": 12, "interestRateBasis": "annual|monthly|daily", "repaymentType": "fixed_emi|flexible_principal", "scheduleType": "monthly|every_n_days", "cycleDays": 30, "nextDueDate": "YYYY-MM-DD" } (only name and balance required; optional fields support flexible-principal and every-N-days loans)
- "add_recurring_bill": { "name": "...", "amount": 499, "frequency": "monthly|yearly|prepaid", "validityDays": 28, "nextDueDate": "YYYY-MM-DD", "essential": false } (validityDays/nextDueDate optional, used for prepaid recharges)
- "log_finance_decision": { "title": "...", "amount": 15000, "reasoning": "..." }

Never claim you already saved a change—always let the user approve it inside Stillwater.`;

export const FOLLOW_UP_EXPORT_PROMPT = `Please turn the Life Areas, Goals, Tasks (next steps), Principles (or principle revisions), key Lessons/Notes, and any Finance updates (cash flow, accounts, debts, recurring bills, or financial decisions) we discussed into a single \`stillwater-proposals\` JSON code block so I can paste it back into Stillwater and approve them with one tap.

Use this exact format:
${PROPOSAL_FORMAT_INSTRUCTIONS}`;
