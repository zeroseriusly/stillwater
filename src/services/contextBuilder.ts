import type { AIMode, Goal, JournalEntry, StillwaterData } from '../types/models';
import { formatMoney } from '../utils/currency';
import { formatShortDate } from '../utils/idAndDate';
import { formatStepsForContext } from '../utils/stepTree';
import {
  computeCashFlow,
  computeDebtCycleInfo,
  computeEmergencyFund,
  computeFinanceStage,
  computeFreedomRunway,
  computeMonthlyBills,
  computeNetWorth,
  STAGE_META,
} from './financeStats';
import { PROPOSAL_FORMAT_INSTRUCTIONS } from './proposalPrompt';

const DAY_MS = 1000 * 60 * 60 * 24;

export function computeDaysAway(lastVisitedAt: string | undefined, now: number = Date.now()): number {
  if (!lastVisitedAt) return 0;
  const last = new Date(lastVisitedAt).getTime();
  if (Number.isNaN(last)) return 0;
  const diff = now - last;
  if (diff <= 0) return 0;
  return Math.floor(diff / DAY_MS);
}

/**
 * Returns active goals that haven't been updated, reviewed, or referenced in a journal entry
 * within `staleDays`. Ordered with focused goals first.
 */
export function findNeglectedPriorities(
  goals: Goal[],
  entries: JournalEntry[],
  now: number = Date.now(),
  staleDays = 14
): Goal[] {
  const cutoff = now - staleDays * DAY_MS;

  const lastEntryByGoal = new Map<string, number>();
  for (const entry of entries) {
    if (!entry.goalId) continue;
    const ts = new Date(entry.createdAt).getTime();
    if (Number.isNaN(ts)) continue;
    const prev = lastEntryByGoal.get(entry.goalId) ?? 0;
    if (ts > prev) lastEntryByGoal.set(entry.goalId, ts);
  }

  return goals
    .filter((goal) => {
      if (goal.status !== 'active') return false;
      const lastReview = new Date(goal.lastReviewedAt || goal.updatedAt || goal.createdAt).getTime();
      const lastUpdate = new Date(goal.updatedAt || goal.createdAt).getTime();
      const lastEntry = lastEntryByGoal.get(goal.id) ?? 0;
      const latestActivity = Math.max(lastReview || 0, lastUpdate || 0, lastEntry);
      return latestActivity < cutoff;
    })
    .sort((a, b) => {
      if (a.focused !== b.focused) return a.focused ? -1 : 1;
      return a.lastReviewedAt.localeCompare(b.lastReviewedAt);
    });
}

export function buildLifeContextSnapshot(
  data: StillwaterData,
  options: { maxEntries?: number; includeNeglectedDays?: number } = {}
): string {
  const maxEntries = options.maxEntries ?? 12;
  const staleDays = options.includeNeglectedDays ?? data.settings.staleGoalDays ?? 14;
  const areaMap = new Map(data.lifeAreas.map((a) => [a.id, a.name]));
  const principleMap = new Map(data.principles.map((p) => [p.id, p.statement]));

  const lines: string[] = [];

  // Active Life Areas
  const activeAreas = data.lifeAreas.filter((a) => !a.archived);
  if (activeAreas.length > 0) {
    lines.push('### Life Areas');
    lines.push(activeAreas.map((a) => `- ${a.name}`).join('\n'));
    lines.push('');
  }

  // Principles
  const relevantPrinciples = data.principles.filter((p) => p.status !== 'retired');
  if (relevantPrinciples.length > 0) {
    lines.push('### Personal Principles');
    for (const p of relevantPrinciples.slice(0, 12)) {
      const area = p.lifeAreaId ? ` [${areaMap.get(p.lifeAreaId) ?? ''}]` : '';
      const statusTag = p.status === 'questioning' ? ' (currently questioning)' : '';
      lines.push(`- [id:${p.id}] "${p.statement}"${statusTag}${area}`);
      if (p.context) lines.push(`  Why it matters: ${p.context}`);
      if (p.revisions.length > 1) {
        const latest = p.revisions[p.revisions.length - 1];
        const prev = p.revisions[p.revisions.length - 2];
        lines.push(`  Previously: "${prev.statement}" → Revised because: ${latest.reason}`);
      }
    }
    lines.push('');
  }

  // Active & Paused Goals
  const activeGoals = data.goals.filter((g) => g.status === 'active');
  const pausedGoals = data.goals.filter((g) => g.status === 'paused');

  if (activeGoals.length > 0) {
    lines.push('### Active Goals & Current Focus');
    for (const g of activeGoals.slice(0, 12)) {
      const focusLabel = g.focused ? ' [Current Focus]' : '';
      const area = g.lifeAreaId ? ` [${areaMap.get(g.lifeAreaId) ?? ''}]` : '';
      lines.push(`- [id:${g.id}] ${g.title}${focusLabel}${area}`);
      if (g.why) lines.push(`  Why: ${g.why}`);
      if (g.linkedPrincipleIds.length > 0) {
        const linkedStatements = g.linkedPrincipleIds
          .map((id) => principleMap.get(id))
          .filter((s): s is string => Boolean(s));
        if (linkedStatements.length > 0) {
          lines.push(
            `  Guided by principle: ${linkedStatements.map((s) => `"${s}"`).join('; ')}`
          );
        }
      }
      if (g.steps.length > 0) {
        lines.push('  Tasks / subtasks:');
        lines.push(
          formatStepsForContext(g.steps, 2)
        );
      }
    }
    lines.push('');
  }

  if (pausedGoals.length > 0) {
    lines.push('### Paused Goals');
    for (const g of pausedGoals.slice(0, 5)) {
      lines.push(`- [id:${g.id}] ${g.title}${g.why ? ` (Why: ${g.why})` : ''}`);
    }
    lines.push('');
  }

  // Quietly neglected priorities
  const neglected = findNeglectedPriorities(data.goals, data.entries, Date.now(), staleDays);
  if (neglected.length > 0) {
    lines.push(`### Active Goals Not Revisited in ${staleDays}+ Days`);
    for (const g of neglected.slice(0, 5)) {
      lines.push(`- ${g.title} (last touched ${formatShortDate(g.lastReviewedAt || g.updatedAt)})`);
    }
    lines.push('');
  }

  // Recent Journal Entries
  const recentEntries = [...data.entries]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, maxEntries);

  if (recentEntries.length > 0) {
    lines.push('### Recent Journal Entries & Memories');
    for (const e of recentEntries) {
      const kind = e.kind ? `[${e.kind}] ` : '';
      const star = e.isMilestone ? '★ ' : '';
      const area = e.lifeAreaId ? ` (${areaMap.get(e.lifeAreaId) ?? ''})` : '';
      lines.push(`- ${formatShortDate(e.createdAt)} ${star}${kind}${area}: ${e.text}`);
    }
    lines.push('');
  }

  // Financial Condition (concise summary when entered)
  const fin = data.finance;
  if (fin) {
    const cf = computeCashFlow(fin);
    const ef = computeEmergencyFund(fin);
    const nw = computeNetWorth(fin);
    const bills = computeMonthlyBills(fin);
    const hasFinance =
      cf.income > 0 ||
      cf.totalOut > 0 ||
      ef.current > 0 ||
      fin.accounts.length > 0 ||
      fin.debts.length > 0 ||
      fin.bills.length > 0 ||
      fin.decisions.length > 0;

    if (hasFinance) {
      const fmt = (n: number) => formatMoney(n, fin.currency);
      const financeAreaId = data.lifeAreas.find(
        (a) => a.id === 'area_finances' || a.name.toLowerCase() === 'finances'
      )?.id;
      const activeFinanceGoals = data.goals.filter(
        (g) =>
          g.status === 'active' &&
          (g.lifeAreaId === financeAreaId || g.lifeAreaId === 'area_finances')
      ).length;
      const stage = computeFinanceStage(fin, activeFinanceGoals);
      const runway = computeFreedomRunway(fin);
      const nextUnmet = !stage.qualifiedStage2
        ? stage.stage1Checks.filter((c) => !c.met).map((c) => `[${c.pillar}] ${c.label}`)
        : !stage.qualifiedStage3
          ? stage.stage2Checks.filter((c) => !c.met).map((c) => `[${c.pillar}] ${c.label}`)
          : [];
      lines.push(`### Financial Condition (currency ${fin.currency})`);
      lines.push(
        `- Readiness stage: ${STAGE_META[stage.earnedStage].title} (Abled · Safe · Successful grow together in every stage)`
      );
      if (nextUnmet.length > 0) {
        lines.push(`- Next milestones: ${nextUnmet.join('; ')}`);
      }
      lines.push(
        `- Toxic debt cutoff: >${stage.toxicThreshold}% APR (${stage.toxicDebts.length} flagged) · EMI load: ${stage.emiPct}% of income`
      );
      if (runway.yearsOfNeedsFunded > 0) {
        lines.push(
          `- Freedom runway: ~${runway.yearsOfNeedsFunded.toFixed(1)} years of Needs funded (Base FI ${runway.baseFiPct}%, Full FI ${runway.fullFiPct}%)`
        );
      }
      if (cf.income > 0 || cf.totalOut > 0) {
        lines.push(
          `- Monthly cash flow: Income ${fmt(cf.income)}, Needs ${fmt(cf.needs)}, Wants ${fmt(cf.wants)}, Leftover ${fmt(cf.leftover)} (${cf.savingsRatePct}% savings rate)`
        );
      }
      if (ef.current > 0) {
        lines.push(
          `- Safety cushion: ${fmt(ef.current)} (~${ef.monthsCovered.toFixed(1)} months covered, target ${ef.targetMonths} months)`
        );
      }
      if (fin.accounts.length > 0 || fin.debts.length > 0) {
        lines.push(
          `- Net worth: ${fmt(nw.netWorth)} (Assets ${fmt(nw.totalAssets)}, Debts ${fmt(nw.totalDebts)})`
        );
      }
      const unpaidDebts = fin.debts.filter((d) => (Number(d.balance) || 0) > 0);
      if (unpaidDebts.length > 0) {
        lines.push(
          `- Debts: ${unpaidDebts
            .map((d) => {
              const info = computeDebtCycleInfo(d);
              const kind =
                info.repaymentType === 'flexible_principal' ? 'flexible principal' : 'fixed';
              const sched =
                info.scheduleType === 'every_n_days' ? `every ${info.cycleDays} days` : 'monthly';
              const pmt =
                info.cyclePayment > 0
                  ? `${fmt(Math.round(info.cyclePayment))} ${info.cycleLabel}`
                  : 'no payment set';
              const due = d.nextDueDate ? `, due ${d.nextDueDate}` : '';
              return `${d.name}: ${fmt(d.balance)} (${kind}, ${sched}, ${info.rateLabel}, ${pmt}${due})`;
            })
            .join('; ')}`
        );
      }
      if (bills.totalMonthly > 0) {
        lines.push(
          `- Active recurring bills: ${fmt(bills.totalMonthly)}/mo (Essential ${fmt(bills.essentialMonthly)}, Optional ${fmt(bills.optionalMonthly)})`
        );
      }
      if (fin.moneyPulseNote) {
        lines.push(`- Money pulse note: ${fin.moneyPulseNote}`);
      }
      if (fin.decisions.length > 0) {
        lines.push(
          `- Recent financial decisions: ${fin.decisions
            .slice(0, 3)
            .map((d) => `${d.title}${d.amount ? ` (${fmt(d.amount)})` : ''}`)
            .join('; ')}`
        );
      }
      lines.push('');
    }
  }

  if (lines.length === 0) {
    return 'The user is just getting started and has not recorded principles, goals, or journal entries yet.';
  }

  return lines.join('\n').trim();
}

export function getModeDescription(mode: AIMode): { label: string; short: string } {
  switch (mode) {
    case 'mentor':
      return { label: 'Mentor', short: 'Thoughtful, direct, grounded guidance without preaching.' };
    case 'analyst':
      return { label: 'Analyst', short: 'Separates facts, patterns, and uncertainty clearly.' };
    case 'thinking_partner':
      return {
        label: 'Thinking Partner',
        short: 'Questions assumptions and highlights contradictions.',
      };
    case 'planner':
      return {
        label: 'Planning Assistant',
        short: 'Turns chosen priorities into calm, realistic steps.',
      };
    default:
      return { label: 'Adaptive', short: 'Matches the tone to what you need right now.' };
  }
}

export function buildResumePrompt(data: StillwaterData, daysAway: number): string {
  const snapshot = buildLifeContextSnapshot(data);
  const awayText =
    daysAway >= 1
      ? `It has been about ${daysAway} ${daysAway === 1 ? 'day' : 'days'} since my last visit.`
      : `I'm choosing to pause and recalibrate today.`;

  return `I'm returning to Stillwater to resume where I left off. ${awayText}

Please walk me through a calm, non-judgmental Resume & Recalibrate flow:
1. Briefly summarize what I was focusing on, the principles guiding me, and any open threads or neglected priorities.
2. Do NOT treat the break or untouched goals as failure.
3. Ask me what has changed in my life recently, and invite me to decide what to resume, revise, pause, or let go.

Here is my current context:
${snapshot}`;
}

export function buildCopyablePrompt(
  data: StillwaterData,
  mode: AIMode,
  topic?: string
): string {
  const snapshot = buildLifeContextSnapshot(data);
  const modeInfo = getModeDescription(mode);
  const topicLine = topic ? `\nWhat I want to explore right now:\n${topic}\n` : '';

  return `You are my calm, thoughtful life reflection partner inside Stillwater.
Role mode: ${modeInfo.label} (${modeInfo.short}).

Guidelines:
- Do not blindly agree with me. Be honest, kind, and direct.
- Separate facts from my recorded notes vs. your interpretations or uncertainty.
- Never treat breaks or missed goals as failure. Changing direction after reflection is growth.
- Never make big life decisions for me; help me think more clearly and keep my own judgment central.
- Avoid hype, gamification, guilt, or long overwhelming lists.

My current life context:
${snapshot}
${topicLine}
When we finish deciding on any updates, include them in the Stillwater format below so I can paste your reply into Stillwater → Reflect → Paste AI Updates and approve them with one tap.

${PROPOSAL_FORMAT_INSTRUCTIONS}

Let's reflect together.`;
}

export function buildOnboardingInterviewPrompt(data: StillwaterData): string {
  const areaNames = data.lifeAreas.filter((a) => !a.archived).map((a) => a.name);
  return `I'm setting up Stillwater, a calm private app for tracking my life direction, evolving principles, and finances.

Please act as a calm, thoughtful guide and walk me through a short 5-question setup interview (ask just 1 or 2 gentle questions at a time so it feels like a relaxed chat):
1. What season of life am I in right now, and what name should Stillwater greet me with?
2. Which 1 or 2 goals matter most right now — and why do they matter to me?
3. What is 1 personal principle or lesson life has taught me that I want to remember?
4. (Optional) What does my rough monthly money picture look like (income, essential needs, safe cash, or any bills/debts)?
5. Is there one thought, worry, or realization I want saved as my first journal entry?

Available Life Areas: ${areaNames.length > 0 ? areaNames.join(', ') : 'Health & Energy, Work & Craft, Relationships, Mind & Learning, Finances, Character & Growth'}.

When I finish answering (or say "I'm done"), summarize what you heard gently and include ONE \`stillwater-proposals\` JSON block at the very end using the exact format below so I can paste your reply straight into Stillwater and approve everything in one tap:

${PROPOSAL_FORMAT_INSTRUCTIONS}

Start warmly with the first question!`;
}
