import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Compass,
  Feather,
  PauseCircle,
  Sparkles,
  X,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import type {
  ActionStep,
  CreditCardItem,
  EntryKind,
  FinanceDebt,
  RecurringBill,
} from '../types/models';
import { buildResumePrompt } from '../services/contextBuilder';
import {
  advanceDueDate,
  computeDebtCycleInfo,
  daysUntilDate,
  getCreditCardNextDates,
} from '../services/financeStats';
import { formatMoney } from '../utils/currency';
import { formatFriendlyDate, formatRelativeDays, nowIso } from '../utils/idAndDate';
import { countOpenSteps, getFirstOpenStep } from '../utils/stepTree';

function OpenStepTree({
  goalId,
  steps,
  onToggle,
  depth = 1,
}: {
  goalId: string;
  steps: ActionStep[];
  onToggle: (goalId: string, stepId: string) => void;
  depth?: number;
}) {
  const open = steps.filter((s) => !s.done);
  const shown = depth === 1 ? open.slice(0, 3) : open;
  if (shown.length === 0) return null;

  return (
    <div
      style={
        depth > 1
          ? {
              marginLeft: 16,
              paddingLeft: 10,
              borderLeft: '1.5px solid var(--border)',
              marginTop: 2,
            }
          : undefined
      }
    >
      {shown.map((step) => (
        <div key={step.id}>
          <div className="step-row">
            <button
              type="button"
              className={`step-check ${step.done ? 'done' : ''}`}
              onClick={() => onToggle(goalId, step.id)}
              aria-label={`Mark "${step.text}" done`}
            >
              {step.done && <Check size={12} strokeWidth={3} />}
            </button>
            <span className="step-text">{step.text}</span>
          </div>
          {step.subtasks && step.subtasks.length > 0 && (
            <OpenStepTree
              goalId={goalId}
              steps={step.subtasks}
              onToggle={onToggle}
              depth={depth + 1}
            />
          )}
        </div>
      ))}
    </div>
  );
}

const QUICK_KINDS: Array<{ id: EntryKind; label: string }> = [
  { id: 'thought', label: 'Thought' },
  { id: 'decision', label: 'Decision' },
  { id: 'lesson', label: 'Lesson' },
  { id: 'struggle', label: 'Struggle' },
  { id: 'experience', label: 'Experience' },
];

export function TodayPage() {
  const {
    data,
    daysAway,
    resumeDismissed,
    dismissResumeCard,
    neglectedGoals,
    addEntry,
    toggleGoalStep,
    touchGoalReviewed,
    changeGoalStatus,
    updateFinance,
    openReflectWithPrompt,
    setActiveTab,
    showToast,
  } = useApp();

  const [quickText, setQuickText] = useState('');
  const [quickKind, setQuickKind] = useState<EntryKind | undefined>(undefined);
  const [quickCaptureFocused, setQuickCaptureFocused] = useState(false);
  const [saving, setSaving] = useState(false);
  const [expandedGoals, setExpandedGoals] = useState<Record<string, boolean>>({});
  const [stepsDoneToday, setStepsDoneToday] = useState(0);
  const [principleOffset, setPrincipleOffset] = useState(0);

  const showQuickControls =
    quickCaptureFocused || quickText.trim().length > 0 || quickKind !== undefined;

  const showResumeCard = !resumeDismissed && daysAway >= data.settings.absenceThresholdDays;

  const focusedGoals = useMemo(
    () => data.goals.filter((g) => g.status === 'active' && g.focused).slice(0, 3),
    [data.goals]
  );

  const activePrinciples = useMemo(
    () => data.principles.filter((p) => p.status !== 'retired'),
    [data.principles]
  );

  const todayDayIndex = useMemo(() => {
    const d = new Date();
    return Math.floor(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 86400000);
  }, []);

  const anchorPrinciple =
    activePrinciples.length > 0
      ? activePrinciples[(todayDayIndex + principleOffset) % activePrinciples.length]
      : undefined;
  const quietNeglectedGoal = neglectedGoals[0];
  const areaMap = useMemo(
    () => new Map(data.lifeAreas.map((a) => [a.id, a])),
    [data.lifeAreas]
  );

  const handleToggleTodayStep = async (goalId: string, stepId: string) => {
    await toggleGoalStep(goalId, stepId);
    setStepsDoneToday((c) => c + 1);
  };

  const handleQuickSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickText.trim()) return;
    setSaving(true);
    try {
      await addEntry({ text: quickText, kind: quickKind });
      setQuickText('');
      setQuickKind(undefined);
      setQuickCaptureFocused(false);
    } finally {
      setSaving(false);
    }
  };

  const handleStartResume = () => {
    openReflectWithPrompt({
      kind: 'resume',
      title: daysAway > 0 ? `Welcome back (${daysAway} days)` : 'Calm Check-in',
      mode: 'adaptive',
      starterPrompt: buildResumePrompt(data, daysAway),
      autoSend: true,
    });
  };

  const recentEntry = data.entries[0];
  const userName = data.settings.userName?.trim();
  const hour = new Date().getHours();
  const timeGreeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const upcomingItems = useMemo(() => {
    const items: Array<
      | {
          key: string;
          kind: 'bill';
          bill: RecurringBill;
          title: string;
          amount: number;
          dueDelta: number;
        }
      | {
          key: string;
          kind: 'debt';
          debt: FinanceDebt;
          title: string;
          amount: number;
          dueDelta: number;
          isFlexible: boolean;
        }
      | {
          key: string;
          kind: 'card_statement';
          card: CreditCardItem;
          title: string;
          amount: number;
          dueDelta: number;
        }
      | {
          key: string;
          kind: 'card_due';
          card: CreditCardItem;
          title: string;
          amount: number;
          dueDelta: number;
        }
    > = [];

    for (const bill of data.finance.bills) {
      if (!bill.active || bill.frequency !== 'prepaid' || !bill.nextDueDate) continue;
      const delta = daysUntilDate(bill.nextDueDate);
      if (delta !== null && delta <= 3) {
        items.push({
          key: `bill_${bill.id}`,
          kind: 'bill',
          bill,
          title: bill.name,
          amount: bill.amount,
          dueDelta: delta,
        });
      }
    }

    for (const debt of data.finance.debts) {
      if ((Number(debt.balance) || 0) <= 0 || !debt.nextDueDate) continue;
      const delta = daysUntilDate(debt.nextDueDate);
      if (delta !== null && delta <= 3) {
        const info = computeDebtCycleInfo(debt);
        items.push({
          key: `debt_${debt.id}`,
          kind: 'debt',
          debt,
          title:
            info.repaymentType === 'flexible_principal'
              ? `${debt.name} interest`
              : `${debt.name} payment`,
          amount: Math.round(info.cyclePayment),
          dueDelta: delta,
          isFlexible: info.repaymentType === 'flexible_principal',
        });
      }
    }

    for (const card of data.finance.creditCards ?? []) {
      const dates = getCreditCardNextDates(card);
      if (dates.isStatementDayToday) {
        items.push({
          key: `card_stmt_${card.id}`,
          kind: 'card_statement',
          card,
          title: `${card.name} statement out`,
          amount: 0,
          dueDelta: 0,
        });
      } else if (!card.billPaid && dates.daysUntilDue <= 3) {
        items.push({
          key: `card_due_${card.id}`,
          kind: 'card_due',
          card,
          title: `${card.name} bill`,
          amount: card.currentBillAmount,
          dueDelta: dates.daysUntilDue,
        });
      }
    }

    items.sort((a, b) => a.dueDelta - b.dueDelta);
    return items;
  }, [data.finance.bills, data.finance.creditCards, data.finance.debts]);

  const handleQuickMarkCardPaid = async (card: CreditCardItem) => {
    const todayIso = new Date().toISOString().slice(0, 10);
    await updateFinance((prev) => ({
      ...prev,
      creditCards: prev.creditCards.map((item) =>
        item.id === card.id
          ? { ...item, billPaid: true, lastPaidAt: todayIso, updatedAt: nowIso() }
          : item
      ),
    }));
    showToast(`${card.name} marked paid in full.`);
  };

  const handleQuickMarkRecharged = async (bill: RecurringBill) => {
    const days = Math.max(1, Math.round(Number(bill.validityDays) || 28));
    const nextDueDate = advanceDueDate(bill.nextDueDate, 'every_n_days', days);
    await updateFinance((prev) => ({
      ...prev,
      bills: prev.bills.map((item) =>
        item.id === bill.id ? { ...item, nextDueDate, updatedAt: nowIso() } : item
      ),
    }));
    showToast(`Marked recharged — next due ${nextDueDate}.`);
  };

  const handleQuickMarkDebtPaid = async (debt: FinanceDebt) => {
    const info = computeDebtCycleInfo(debt);
    const nextDueDate = advanceDueDate(debt.nextDueDate, info.scheduleType, info.cycleDays);
    await updateFinance((prev) => ({
      ...prev,
      debts: prev.debts.map((item) =>
        item.id === debt.id ? { ...item, nextDueDate, updatedAt: nowIso() } : item
      ),
    }));
    showToast(
      info.repaymentType === 'flexible_principal'
        ? `Interest marked paid — next due ${nextDueDate}.`
        : `Payment marked — next due ${nextDueDate}.`
    );
  };

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <p className="text-xs text-muted" style={{ textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            {formatFriendlyDate()}
          </p>
          <h1 style={{ marginTop: 4 }}>
            {showResumeCard
              ? userName
                ? `Welcome back, ${userName}.`
                : 'Welcome back.'
              : userName
                ? `${timeGreeting}, ${userName}.`
                : 'Stay close to what matters.'}
          </h1>
          <p className="page-subtitle">
            {showResumeCard
              ? 'No catching up required. Just pick up the thread from where you are today.'
              : 'A calm snapshot of your direction, your thoughts, and one small step forward.'}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          title="Calm life check-in with AI"
          onClick={handleStartResume}
        >
          <Compass size={15} />
          Check in
        </button>
      </header>

      {/* Defining Feature: Welcome Back / Resume where I left off */}
      {showResumeCard && (
        <section className="card-warm stack-md" aria-label="Resume where you left off">
          <div className="row-between">
            <span className="section-label" style={{ color: 'var(--accent-warm)' }}>
              <Sparkles size={13} /> Welcome back after {daysAway} {daysAway === 1 ? 'day' : 'days'}
            </span>
            <button
              type="button"
              className="icon-btn"
              onClick={dismissResumeCard}
              aria-label="Dismiss welcome back card"
            >
              <X size={16} />
            </button>
          </div>

          <p className="text-secondary" style={{ fontSize: '0.95rem', lineHeight: 1.6 }}>
            A pause isn’t a failure. Before jumping into tasks, here is where your life thread
            last rested:
          </p>

          <div className="stack-sm" style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
            {focusedGoals.length > 0 && (
              <div>
                <strong>What you were focusing on:</strong>{' '}
                {focusedGoals.map((g) => g.title).join(' · ')}
              </div>
            )}
            {anchorPrinciple && (
              <div>
                <strong>Guiding principle:</strong> “{anchorPrinciple.statement}”
              </div>
            )}
            {recentEntry && (
              <div>
                <strong>Last note ({formatRelativeDays(recentEntry.createdAt)}):</strong>{' '}
                {recentEntry.text.length > 140
                  ? `${recentEntry.text.slice(0, 140)}…`
                  : recentEntry.text}
              </div>
            )}
            {neglectedGoals.length > 0 && (
              <div>
                <strong>Quietly waiting:</strong> {neglectedGoals.length}{' '}
                {neglectedGoals.length === 1 ? 'active goal has' : 'active goals have'} not been
                revisited in a while—decide gently whether to resume, pause, or let go.
              </div>
            )}
          </div>

          <div className="row-wrap" style={{ marginTop: 4 }}>
            <button type="button" className="btn btn-primary" onClick={handleStartResume}>
              Start Calm Resume Session
              <ArrowRight size={15} />
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={dismissResumeCard}>
              Maybe later
            </button>
          </div>
        </section>
      )}

      {/* Quick Capture */}
      <form className="card stack-md" onSubmit={handleQuickSave}>
        <div className="row-between">
          <span className="section-label">
            <Feather size={13} /> Quick capture
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setActiveTab('journal')}
          >
            Open journal
          </button>
        </div>

        <textarea
          className="textarea"
          style={{ minHeight: showQuickControls ? 74 : 52 }}
          placeholder="What’s on your mind right now? A thought, a small lesson, a decision, or just how today feels..."
          value={quickText}
          onFocus={() => setQuickCaptureFocused(true)}
          onChange={(e) => setQuickText(e.target.value)}
        />

        {showQuickControls && (
          <div className="row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div className="pill-row">
              {QUICK_KINDS.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  className={`pill ${quickKind === k.id ? 'active' : ''}`}
                  onClick={() => setQuickKind(quickKind === k.id ? undefined : k.id)}
                >
                  {k.label}
                </button>
              ))}
            </div>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              disabled={saving || !quickText.trim()}
            >
              {saving ? 'Saving...' : 'Save note'}
            </button>
          </div>
        )}
      </form>

      {/* Upcoming Payments Whisper (only shown when something is due within 3 days) */}
      {upcomingItems.length > 0 && (
        <section className="card-quiet stack-sm" aria-label="Upcoming payments">
          <div className="row-between">
            <span className="section-label" style={{ color: 'var(--accent-warm)' }}>
              <Bell size={13} /> Coming up soon
            </span>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setActiveTab('finances')}
            >
              Open Finances
            </button>
          </div>
          {upcomingItems.map((item) => {
            const whenText =
              item.dueDelta === 0
                ? 'Due today'
                : item.dueDelta > 0
                  ? `Due in ${item.dueDelta}d`
                  : `${Math.abs(item.dueDelta)}d ago`;
            return (
              <div key={item.key} className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
                <span className="text-sm text-secondary">
                  <strong>{item.title}</strong>
                  {item.amount > 0 ? ` · ${formatMoney(item.amount, data.finance.currency)}` : ''} ·{' '}
                  {whenText}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                  onClick={() => {
                    if (item.kind === 'bill') {
                      handleQuickMarkRecharged(item.bill);
                    } else if (item.kind === 'debt') {
                      handleQuickMarkDebtPaid(item.debt);
                    } else if (item.kind === 'card_due' && item.amount > 0) {
                      handleQuickMarkCardPaid(item.card);
                    } else {
                      setActiveTab('finances');
                    }
                  }}
                >
                  <CheckCircle2 size={13} />
                  {item.kind === 'bill'
                    ? 'Recharged'
                    : item.kind === 'debt'
                      ? item.isFlexible
                        ? 'Mark Interest Paid'
                        : 'Mark Paid'
                      : item.kind === 'card_due' && item.amount > 0
                        ? 'Paid in Full'
                        : 'Enter bill'}
                </button>
              </div>
            );
          })}
        </section>
      )}

      {/* Current Focus (up to 3 goals) */}
      <section className="stack-md">
        <div className="row-between">
          <span className="section-label">Current focus ({focusedGoals.length}/3)</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setActiveTab('direction')}
          >
            Manage direction
          </button>
        </div>

        {stepsDoneToday > 0 && (
          <p className="text-xs" style={{ color: 'var(--accent)', marginTop: -8 }}>
            {stepsDoneToday === 1
              ? 'Nice — one real step moved forward today.'
              : `${stepsDoneToday} real steps moved forward today — steady progress.`}
          </p>
        )}

        {focusedGoals.length === 0 ? (
          <div className="card-quiet empty-state">
            <p className="text-sm">
              Nothing pinned to Today yet. Keep it simple—pick 1 to 3 goals that genuinely matter
              right now.
            </p>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setActiveTab('direction')}
            >
              Choose a focus
            </button>
          </div>
        ) : (
          <div className="stack-md">
            {focusedGoals.map((goal) => {
              const area = goal.lifeAreaId ? areaMap.get(goal.lifeAreaId) : undefined;
              const totalOpen = countOpenSteps(goal.steps);
              const firstOpen = getFirstOpenStep(goal.steps);
              const isExpanded = Boolean(expandedGoals[goal.id]);
              return (
                <article key={goal.id} className="card stack-sm">
                  <div className="row-between" style={{ alignItems: 'flex-start' }}>
                    <div className="stack-sm" style={{ gap: 4 }}>
                      <h3>{goal.title}</h3>
                      {goal.why && (
                        <p className="text-sm text-muted" style={{ lineHeight: 1.5 }}>
                          {goal.why}
                        </p>
                      )}
                    </div>
                    {area && (
                      <span className="pill" style={{ flexShrink: 0 }}>
                        <span className="pill-dot" style={{ backgroundColor: area.color }} />
                        {area.name}
                      </span>
                    )}
                  </div>

                  {totalOpen > 0 && (
                    <div className="stack-sm" style={{ marginTop: 4, gap: 4 }}>
                      {isExpanded ? (
                        <OpenStepTree
                          goalId={goal.id}
                          steps={goal.steps}
                          onToggle={handleToggleTodayStep}
                        />
                      ) : (
                        firstOpen && (
                          <div className="step-row">
                            <button
                              type="button"
                              className="step-check"
                              onClick={() => handleToggleTodayStep(goal.id, firstOpen.id)}
                              aria-label={`Mark "${firstOpen.text}" done`}
                            />
                            <span className="step-text">{firstOpen.text}</span>
                          </div>
                        )
                      )}

                      {totalOpen > 1 && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{
                            alignSelf: 'flex-start',
                            padding: '2px 6px',
                            fontSize: '0.78rem',
                            color: 'var(--text-muted)',
                          }}
                          onClick={() =>
                            setExpandedGoals((prev) => ({
                              ...prev,
                              [goal.id]: !isExpanded,
                            }))
                          }
                        >
                          {isExpanded ? (
                            <>
                              <ChevronDown size={13} /> Hide extra steps
                            </>
                          ) : (
                            <>
                              <ChevronRight size={13} /> Show {totalOpen - 1} more{' '}
                              {totalOpen - 1 === 1 ? 'step' : 'steps'}
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Quiet Drift Notice (at most 1 gentle card) */}
      {quietNeglectedGoal && (
        <section className="card-sage stack-sm" aria-label="Gentle check-in">
          <span className="section-label" style={{ color: 'var(--accent)' }}>
            Gentle check-in
          </span>
          <p className="text-secondary" style={{ fontSize: '0.94rem' }}>
            You haven’t revisited <strong>{quietNeglectedGoal.title}</strong> since{' '}
            {formatRelativeDays(quietNeglectedGoal.lastReviewedAt || quietNeglectedGoal.updatedAt).toLowerCase()}
            . Does it still deserve space in this season?
          </p>
          <div className="row-wrap" style={{ marginTop: 4 }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                openReflectWithPrompt({
                  kind: 'decision',
                  title: `Check in: ${quietNeglectedGoal.title}`,
                  mode: 'thinking_partner',
                  starterPrompt: `I haven't touched my goal "${quietNeglectedGoal.title}" (Why: ${quietNeglectedGoal.why || 'not written yet'}) for a while. Help me calmly decide whether to keep it, simplify it, pause it, or let it go.`,
                  autoSend: true,
                })
              }
            >
              Reflect on it
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() =>
                changeGoalStatus(
                  quietNeglectedGoal.id,
                  'paused',
                  'Paused gently during a Today check-in.'
                )
              }
            >
              <PauseCircle size={14} />
              Pause gently
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => touchGoalReviewed(quietNeglectedGoal.id)}
            >
              Still matters
            </button>
          </div>
        </section>
      )}

      {/* Anchor Principle */}
      {anchorPrinciple && (
        <section className="card-quiet stack-sm">
          <div className="row-between">
            <span className="section-label">Principle to remember</span>
            <div className="row" style={{ gap: 2 }}>
              {activePrinciples.length > 1 && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setPrincipleOffset((n) => n + 1)}
                >
                  Another
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setActiveTab('direction')}
              >
                All principles
              </button>
            </div>
          </div>
          <p
            className="font-serif"
            style={{ fontSize: '1.18rem', lineHeight: 1.5, color: 'var(--text)' }}
          >
            “{anchorPrinciple.statement}”
          </p>
          {anchorPrinciple.context && (
            <p className="text-sm text-muted">{anchorPrinciple.context}</p>
          )}
        </section>
      )}
    </div>
  );
}
