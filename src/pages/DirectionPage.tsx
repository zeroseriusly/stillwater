import { useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Compass,
  Edit3,
  History,
  MessageCircle,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import type {
  ActionStep,
  Goal,
  GoalStatus,
  LifeArea,
  Principle,
  PrincipleStatus,
} from '../types/models';
import { formatShortDate } from '../utils/idAndDate';
import { MAX_STEP_DEPTH } from '../utils/stepTree';

const AREA_COLORS = ['#4F6D5A', '#5B6B7C', '#A1685E', '#736582', '#B67B43', '#6C7055', '#4D7378'];

function StepTreeNode({
  goalId,
  step,
  depth,
  onToggle,
  onEdit,
  onAddSubtask,
  onDelete,
}: {
  goalId: string;
  step: ActionStep;
  depth: number;
  onToggle: (goalId: string, stepId: string) => void;
  onEdit: (goalId: string, stepId: string, newText: string) => void;
  onAddSubtask: (goalId: string, text: string, parentStepId: string) => Promise<boolean>;
  onDelete: (goalId: string, stepId: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(step.text);
  const [addingChild, setAddingChild] = useState(false);
  const [childDraft, setChildDraft] = useState('');
  const [subtasksOpen, setSubtasksOpen] = useState(false);

  const canHaveSubtasks = depth < MAX_STEP_DEPTH;
  const childCount = step.subtasks?.length ?? 0;

  const submitEdit = () => {
    if (editDraft.trim()) {
      onEdit(goalId, step.id, editDraft.trim());
    }
    setEditing(false);
  };

  const submitChild = async () => {
    if (!childDraft.trim()) return;
    const ok = await onAddSubtask(goalId, childDraft.trim(), step.id);
    if (ok) {
      setChildDraft('');
      setAddingChild(false);
      setSubtasksOpen(true);
    }
  };

  return (
    <div className="stack-sm" style={{ gap: 2 }}>
      <div className="step-row" style={{ alignItems: 'center' }}>
        <button
          type="button"
          className={`step-check ${step.done ? 'done' : ''}`}
          style={{ marginTop: 0 }}
          onClick={() => onToggle(goalId, step.id)}
          aria-label={`Toggle "${step.text}"`}
        >
          {step.done && <Check size={12} strokeWidth={3} />}
        </button>

        {editing ? (
          <div className="row" style={{ flex: 1, gap: 6, flexWrap: 'wrap' }}>
            <input
              className="input"
              style={{ flex: 1, minWidth: 140, padding: '4px 8px', fontSize: '0.86rem' }}
              value={editDraft}
              onChange={(e) => setEditDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  submitEdit();
                } else if (e.key === 'Escape') {
                  setEditing(false);
                  setEditDraft(step.text);
                }
              }}
              autoFocus
            />
            <button type="button" className="btn btn-primary btn-sm" onClick={submitEdit}>
              Save
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setEditing(false);
                setEditDraft(step.text);
              }}
            >
              Cancel
            </button>
          </div>
        ) : (
          <>
            <span className={`step-text ${step.done ? 'done' : ''}`}>{step.text}</span>
            <div className="row" style={{ gap: 2, flexShrink: 0 }}>
              {childCount > 0 && (
                <button
                  type="button"
                  className="pill"
                  aria-label="Toggle subtasks"
                  style={{
                    fontSize: '0.7rem',
                    padding: '1px 7px',
                    cursor: 'pointer',
                    gap: 2,
                    display: 'inline-flex',
                    alignItems: 'center',
                  }}
                  onClick={() => setSubtasksOpen(!subtasksOpen)}
                >
                  {subtasksOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                  {childCount}
                </button>
              )}
              {canHaveSubtasks && (
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 24, height: 24 }}
                  title={`Add level ${depth + 1} subtask`}
                  aria-label={`Add subtask under "${step.text}"`}
                  onClick={() => setAddingChild(!addingChild)}
                >
                  <Plus size={12} />
                </button>
              )}
              <button
                type="button"
                className="icon-btn"
                style={{ width: 24, height: 24 }}
                title="Edit task"
                aria-label={`Edit "${step.text}"`}
                onClick={() => {
                  setEditDraft(step.text);
                  setEditing(true);
                }}
              >
                <Edit3 size={11} />
              </button>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 24, height: 24 }}
                title="Remove task"
                aria-label={`Remove "${step.text}"`}
                onClick={() => onDelete(goalId, step.id)}
              >
                <X size={12} />
              </button>
            </div>
          </>
        )}
      </div>

      {/* Add subtask inline row */}
      {addingChild && canHaveSubtasks && (
        <div
          className="row"
          style={{
            marginLeft: 16,
            paddingLeft: 10,
            borderLeft: '1.5px solid var(--border)',
            paddingTop: 3,
            paddingBottom: 3,
            gap: 6,
          }}
        >
          <input
            className="input"
            style={{ flex: 1, padding: '5px 8px', fontSize: '0.83rem' }}
            placeholder={`Add level ${depth + 1} subtask...`}
            value={childDraft}
            onChange={(e) => setChildDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                submitChild();
              } else if (e.key === 'Escape') {
                setAddingChild(false);
                setChildDraft('');
              }
            }}
            autoFocus
          />
          <button type="button" className="btn btn-secondary btn-sm" onClick={submitChild}>
            Add
          </button>
          <button
            type="button"
            className="icon-btn"
            style={{ width: 26, height: 26 }}
            onClick={() => {
              setAddingChild(false);
              setChildDraft('');
            }}
            aria-label="Cancel subtask"
          >
            <X size={12} />
          </button>
        </div>
      )}

      {/* Recursive nested subtasks (max 3 levels, collapsed by default) */}
      {subtasksOpen && step.subtasks && step.subtasks.length > 0 && (
        <div
          className="stack-sm"
          style={{
            marginLeft: 16,
            paddingLeft: 10,
            borderLeft: '1.5px solid var(--border)',
            gap: 2,
          }}
        >
          {step.subtasks.map((child) => (
            <StepTreeNode
              key={child.id}
              goalId={goalId}
              step={child}
              depth={depth + 1}
              onToggle={onToggle}
              onEdit={onEdit}
              onAddSubtask={onAddSubtask}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function DirectionPage() {
  const {
    data,
    addGoal,
    updateGoal,
    changeGoalStatus,
    toggleGoalFocus,
    addGoalStep,
    editGoalStep,
    toggleGoalStep,
    deleteGoalStep,
    removeGoal,
    addPrinciple,
    revisePrincipleItem,
    updatePrincipleMeta,
    removePrinciple,
    upsertLifeArea,
    openReflectWithPrompt,
  } = useApp();

  const [subTab, setSubTab] = useState<'goals' | 'principles' | 'areas'>('goals');

  // Goals state
  const [goalFilter, setGoalFilter] = useState<GoalStatus>('active');
  const [showNewGoal, setShowNewGoal] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalWhy, setGoalWhy] = useState('');
  const [goalAreaId, setGoalAreaId] = useState('');
  const [goalPrincipleId, setGoalPrincipleId] = useState('');
  const [goalFirstStep, setGoalFirstStep] = useState('');
  const [goalFocus, setGoalFocus] = useState(true);
  const [stepDrafts, setStepDrafts] = useState<Record<string, string>>({});

  // Goal inline edit state
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [editGoalTitle, setEditGoalTitle] = useState('');
  const [editGoalWhy, setEditGoalWhy] = useState('');
  const [editGoalAreaId, setEditGoalAreaId] = useState('');
  const [editGoalPrincipleId, setEditGoalPrincipleId] = useState('');

  // Goal status menu & expandable history
  const [openStatusMenuId, setOpenStatusMenuId] = useState<string | null>(null);
  const [expandedGoalHistory, setExpandedGoalHistory] = useState<Record<string, boolean>>({});

  // Goal status modal
  const [statusModal, setStatusModal] = useState<{ goal: Goal; target: GoalStatus } | null>(null);
  const [statusNote, setStatusNote] = useState('');

  // Principles state
  const [showNewPrinciple, setShowNewPrinciple] = useState(false);
  const [prinStatement, setPrinStatement] = useState('');
  const [prinContext, setPrinContext] = useState('');
  const [prinAreaId, setPrinAreaId] = useState('');
  const [prinStatus, setPrinStatus] = useState<PrincipleStatus>('active');
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});

  // Principle inline meta edit state
  const [editingPrinId, setEditingPrinId] = useState<string | null>(null);
  const [editPrinContext, setEditPrinContext] = useState('');
  const [editPrinAreaId, setEditPrinAreaId] = useState('');

  // Revise Principle modal
  const [revising, setRevising] = useState<Principle | null>(null);
  const [revStatement, setRevStatement] = useState('');
  const [revReason, setRevReason] = useState('');
  const [revStatus, setRevStatus] = useState<PrincipleStatus>('active');

  // Life area edit state
  const [editingArea, setEditingArea] = useState<{
    id?: string;
    name: string;
    description: string;
    color: string;
  } | null>(null);

  const areaMap = useMemo(() => new Map(data.lifeAreas.map((a) => [a.id, a])), [data.lifeAreas]);
  const activeAreas = useMemo(() => data.lifeAreas.filter((a) => !a.archived), [data.lifeAreas]);
  const principleMap = useMemo(
    () => new Map(data.principles.map((p) => [p.id, p])),
    [data.principles]
  );
  const linkablePrinciples = useMemo(
    () => data.principles.filter((p) => p.status !== 'retired'),
    [data.principles]
  );

  const filteredGoals = useMemo(
    () => data.goals.filter((g) => g.status === goalFilter),
    [data.goals, goalFilter]
  );

  const handleCreateGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    await addGoal({
      title: goalTitle,
      why: goalWhy,
      lifeAreaId: goalAreaId || undefined,
      linkedPrincipleIds: goalPrincipleId ? [goalPrincipleId] : [],
      focused: goalFocus,
      firstStep: goalFirstStep,
    });
    setGoalTitle('');
    setGoalWhy('');
    setGoalAreaId('');
    setGoalPrincipleId('');
    setGoalFirstStep('');
    setGoalFocus(true);
    setShowNewGoal(false);
  };

  const startEditGoal = (g: Goal) => {
    setEditingGoalId(g.id);
    setEditGoalTitle(g.title);
    setEditGoalWhy(g.why);
    setEditGoalAreaId(g.lifeAreaId ?? '');
    setEditGoalPrincipleId(g.linkedPrincipleIds[0] ?? '');
  };

  const saveEditGoal = async (g: Goal) => {
    if (!editGoalTitle.trim()) return;
    await updateGoal({
      ...g,
      title: editGoalTitle.trim(),
      why: editGoalWhy.trim(),
      lifeAreaId: editGoalAreaId || undefined,
      linkedPrincipleIds: editGoalPrincipleId ? [editGoalPrincipleId] : [],
    });
    setEditingGoalId(null);
  };

  const handleAddStep = async (goalId: string) => {
    const draft = (stepDrafts[goalId] ?? '').trim();
    if (!draft) return;
    await addGoalStep(goalId, draft, null);
    setStepDrafts((prev) => ({ ...prev, [goalId]: '' }));
  };

  const confirmStatusChange = async () => {
    if (!statusModal) return;
    await changeGoalStatus(statusModal.goal.id, statusModal.target, statusNote);
    setStatusModal(null);
    setStatusNote('');
  };

  const handleCreatePrinciple = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prinStatement.trim()) return;
    await addPrinciple({
      statement: prinStatement,
      context: prinContext,
      lifeAreaId: prinAreaId || undefined,
      status: prinStatus,
    });
    setPrinStatement('');
    setPrinContext('');
    setPrinAreaId('');
    setPrinStatus('active');
    setShowNewPrinciple(false);
  };

  const startEditPrinMeta = (p: Principle) => {
    setEditingPrinId(p.id);
    setEditPrinContext(p.context);
    setEditPrinAreaId(p.lifeAreaId ?? '');
  };

  const saveEditPrinMeta = async (id: string) => {
    await updatePrincipleMeta(id, {
      context: editPrinContext.trim(),
      lifeAreaId: editPrinAreaId || undefined,
    });
    setEditingPrinId(null);
  };

  const openReviseModal = (p: Principle) => {
    setRevising(p);
    setRevStatement(p.statement);
    setRevReason('');
    setRevStatus(p.status);
  };

  const handleConfirmRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revising || !revStatement.trim()) return;
    await revisePrincipleItem(revising.id, revStatement, revReason, revStatus);
    setExpandedHistory((prev) => ({ ...prev, [revising.id]: true }));
    setRevising(null);
  };

  const handleSaveArea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingArea || !editingArea.name.trim()) return;
    await upsertLifeArea(editingArea);
    setEditingArea(null);
  };

  const toggleArchiveArea = async (area: LifeArea) => {
    await upsertLifeArea({ ...area, archived: !area.archived });
  };

  const principleGroups: Array<{ status: PrincipleStatus; label: string }> = [
    { status: 'active', label: 'Living by these' },
    { status: 'questioning', label: 'Currently questioning' },
    { status: 'retired', label: 'Past principles (retired)' },
  ];

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <h1>Direction</h1>
          <p className="page-subtitle">
            Goals connected to their purpose, living principles, and the areas of life that matter
            to you.
          </p>
        </div>

        <div className="segmented" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'goals'}
            className={`segmented-btn ${subTab === 'goals' ? 'active' : ''}`}
            onClick={() => setSubTab('goals')}
          >
            Goals
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'principles'}
            className={`segmented-btn ${subTab === 'principles' ? 'active' : ''}`}
            onClick={() => setSubTab('principles')}
          >
            Principles
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'areas'}
            className={`segmented-btn ${subTab === 'areas' ? 'active' : ''}`}
            onClick={() => setSubTab('areas')}
          >
            Life Areas
          </button>
        </div>
      </header>

      {/* GOALS SUB-TAB */}
      {subTab === 'goals' && (
        <div className="stack-md">
          <div className="row-between" style={{ flexWrap: 'wrap' }}>
            <div className="pill-row">
              {(['active', 'paused', 'completed', 'let_go'] as GoalStatus[]).map((status) => {
                const count = data.goals.filter((g) => g.status === status).length;
                const label =
                  status === 'active'
                    ? 'Active'
                    : status === 'paused'
                      ? 'Paused'
                      : status === 'completed'
                        ? 'Completed'
                        : 'Let Go';
                return (
                  <button
                    key={status}
                    type="button"
                    className={`pill ${goalFilter === status ? 'active' : ''}`}
                    onClick={() => setGoalFilter(status)}
                  >
                    {label} ({count})
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setShowNewGoal(!showNewGoal)}
            >
              <Plus size={15} /> New goal
            </button>
          </div>

          {showNewGoal && (
            <form className="card stack-md" onSubmit={handleCreateGoal}>
              <h3>Add a meaningful goal</h3>
              <div className="field">
                <label className="field-label" htmlFor="goal-title">
                  What are you moving toward?
                </label>
                <input
                  id="goal-title"
                  className="input"
                  placeholder="e.g. Build a steadier evening wind-down"
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="goal-why">
                  Why does this matter to you?
                </label>
                <textarea
                  id="goal-why"
                  className="textarea"
                  style={{ minHeight: 68 }}
                  placeholder="Remind your future self what makes this worth doing..."
                  value={goalWhy}
                  onChange={(e) => setGoalWhy(e.target.value)}
                />
              </div>
              <div className="row-wrap" style={{ gap: 10 }}>
                <div className="field" style={{ flex: 1, minWidth: 160 }}>
                  <label className="field-label" htmlFor="goal-area">
                    Life area
                  </label>
                  <select
                    id="goal-area"
                    className="select"
                    value={goalAreaId}
                    onChange={(e) => setGoalAreaId(e.target.value)}
                  >
                    <option value="">None</option>
                    {activeAreas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field" style={{ flex: 1, minWidth: 180 }}>
                  <label className="field-label" htmlFor="goal-first-step">
                    First task (optional)
                  </label>
                  <input
                    id="goal-first-step"
                    className="input"
                    placeholder="Something gentle and doable"
                    value={goalFirstStep}
                    onChange={(e) => setGoalFirstStep(e.target.value)}
                  />
                </div>
              </div>
              {linkablePrinciples.length > 0 && (
                <div className="field">
                  <label className="field-label" htmlFor="goal-principle">
                    Guided by principle (optional)
                  </label>
                  <select
                    id="goal-principle"
                    className="select"
                    value={goalPrincipleId}
                    onChange={(e) => setGoalPrincipleId(e.target.value)}
                  >
                    <option value="">None</option>
                    {linkablePrinciples.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.statement.length > 70 ? `${p.statement.slice(0, 70)}…` : p.statement}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <label className="row text-sm text-secondary" style={{ cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={goalFocus}
                  onChange={(e) => setGoalFocus(e.target.checked)}
                />
                Pin to Today’s Current Focus (up to 3 at a time)
              </label>
              <div className="row">
                <button type="submit" className="btn btn-primary btn-sm">
                  Save goal
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowNewGoal(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {filteredGoals.length === 0 ? (
            <div className="card-quiet empty-state">
              {goalFilter === 'active' ? (
                <>
                  <p className="text-sm">
                    No active goals here yet — even one small thing you care about (like ‘Walk 20
                    minutes daily’ or ‘Read before bed’) is enough to begin.
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => setShowNewGoal(true)}
                  >
                    <Plus size={14} /> Add your first goal
                  </button>
                </>
              ) : (
                <p className="text-sm">No {goalFilter.replace('_', ' ')} goals here yet.</p>
              )}
            </div>
          ) : (
            <div className="stack-md">
              {filteredGoals.map((goal) => {
                const area = goal.lifeAreaId ? areaMap.get(goal.lifeAreaId) : undefined;
                const linkedPrinciples = goal.linkedPrincipleIds
                  .map((id) => principleMap.get(id))
                  .filter((p): p is Principle => Boolean(p));
                const isEditingGoal = editingGoalId === goal.id;
                const isStatusMenuOpen = openStatusMenuId === goal.id;
                const goalHistoryOpen = Boolean(expandedGoalHistory[goal.id]);

                return (
                  <article key={goal.id} className="card stack-md">
                    {isEditingGoal ? (
                      <div className="stack-sm">
                        <input
                          className="input"
                          value={editGoalTitle}
                          onChange={(e) => setEditGoalTitle(e.target.value)}
                          placeholder="Goal title"
                        />
                        <textarea
                          className="textarea"
                          style={{ minHeight: 62 }}
                          value={editGoalWhy}
                          onChange={(e) => setEditGoalWhy(e.target.value)}
                          placeholder="Why this matters"
                        />
                        <select
                          aria-label="Edit goal life area"
                          className="select"
                          value={editGoalAreaId}
                          onChange={(e) => setEditGoalAreaId(e.target.value)}
                        >
                          <option value="">No life area</option>
                          {activeAreas.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                        {linkablePrinciples.length > 0 && (
                          <select
                            aria-label="Edit guided principle"
                            className="select"
                            value={editGoalPrincipleId}
                            onChange={(e) => setEditGoalPrincipleId(e.target.value)}
                          >
                            <option value="">Guided by principle (optional)</option>
                            {linkablePrinciples.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.statement.length > 70
                                  ? `${p.statement.slice(0, 70)}…`
                                  : p.statement}
                              </option>
                            ))}
                          </select>
                        )}
                        <div className="row">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => saveEditGoal(goal)}
                          >
                            Save goal
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setEditingGoalId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        className="row-between"
                        style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}
                      >
                        <div className="stack-sm" style={{ gap: 4, flex: 1, minWidth: 200 }}>
                          <div className="row-wrap" style={{ gap: 8 }}>
                            <h3>{goal.title}</h3>
                            {area && (
                              <span className="pill">
                                <span
                                  className="pill-dot"
                                  style={{ backgroundColor: area.color }}
                                />
                                {area.name}
                              </span>
                            )}
                          </div>
                          {goal.why && <p className="text-sm text-muted">{goal.why}</p>}
                          {linkedPrinciples.map((lp) => (
                            <button
                              key={lp.id}
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{
                                alignSelf: 'flex-start',
                                padding: '2px 0',
                                fontSize: '0.8rem',
                                color: 'var(--accent)',
                                whiteSpace: 'normal',
                                textAlign: 'left',
                                height: 'auto',
                              }}
                              onClick={() => setSubTab('principles')}
                            >
                              <Compass size={12} style={{ flexShrink: 0 }} />
                              <span>
                                Guided by: <em className="font-serif">“{lp.statement}”</em>
                              </span>
                            </button>
                          ))}
                        </div>

                        <div className="row" style={{ gap: 4 }}>
                          {goal.status === 'active' && (
                            <button
                              type="button"
                              className={`pill ${goal.focused ? 'pill-warm' : ''}`}
                              onClick={() => toggleGoalFocus(goal.id)}
                              title="Pin to Today (max 3)"
                            >
                              <Star size={12} fill={goal.focused ? 'currentColor' : 'none'} />
                              {goal.focused ? 'Focused' : 'Focus'}
                            </button>
                          )}
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 30, height: 30 }}
                            title="Edit goal"
                            aria-label="Edit goal"
                            onClick={() => startEditGoal(goal)}
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            style={{ width: 30, height: 30 }}
                            title="Delete goal"
                            onClick={() => removeGoal(goal.id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 3-Level Nested Tasks & Subtasks */}
                    {goal.status === 'active' && (
                      <div className="stack-sm">
                        {goal.steps.map((step) => (
                          <StepTreeNode
                            key={step.id}
                            goalId={goal.id}
                            step={step}
                            depth={1}
                            onToggle={toggleGoalStep}
                            onEdit={editGoalStep}
                            onAddSubtask={addGoalStep}
                            onDelete={deleteGoalStep}
                          />
                        ))}

                        <div className="row" style={{ marginTop: 4 }}>
                          <input
                            className="input"
                            style={{ padding: '7px 10px', fontSize: '0.86rem' }}
                            placeholder="Add a small next step..."
                            value={stepDrafts[goal.id] ?? ''}
                            onChange={(e) =>
                              setStepDrafts((prev) => ({ ...prev, [goal.id]: e.target.value }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddStep(goal.id);
                              }
                            }}
                          />
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleAddStep(goal.id)}
                          >
                            Add
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Status actions */}
                    <div
                      className="stack-sm"
                      style={{ paddingTop: 6, borderTop: '1px solid var(--border)', gap: 8 }}
                    >
                      <div className="row-wrap" style={{ gap: 6, alignItems: 'center' }}>
                        {goal.status === 'active' ? (
                          <>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              aria-expanded={isStatusMenuOpen}
                              onClick={() =>
                                setOpenStatusMenuId(isStatusMenuOpen ? null : goal.id)
                              }
                            >
                              Status {isStatusMenuOpen ? '▴' : '▾'}
                            </button>
                            {isStatusMenuOpen && (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => {
                                    setOpenStatusMenuId(null);
                                    setStatusModal({ goal, target: 'completed' });
                                    setStatusNote('');
                                  }}
                                >
                                  Complete
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => {
                                    setOpenStatusMenuId(null);
                                    setStatusModal({ goal, target: 'paused' });
                                    setStatusNote('');
                                  }}
                                >
                                  Pause gently
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => {
                                    setOpenStatusMenuId(null);
                                    setStatusModal({ goal, target: 'let_go' });
                                    setStatusNote('');
                                  }}
                                >
                                  Let go
                                </button>
                              </>
                            )}
                          </>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              setStatusModal({ goal, target: 'active' });
                              setStatusNote('');
                            }}
                          >
                            Resume this goal
                          </button>
                        )}
                        {goal.statusHistory.length > 1 && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ marginLeft: 'auto', fontSize: '0.78rem' }}
                            aria-expanded={goalHistoryOpen}
                            onClick={() =>
                              setExpandedGoalHistory((prev) => ({
                                ...prev,
                                [goal.id]: !goalHistoryOpen,
                              }))
                            }
                          >
                            <History size={12} />
                            Last changed{' '}
                            {formatShortDate(
                              goal.statusHistory[goal.statusHistory.length - 1].createdAt
                            )}{' '}
                            {goalHistoryOpen ? '▴' : '▾'}
                          </button>
                        )}
                      </div>

                      {goalHistoryOpen && goal.statusHistory.length > 1 && (
                        <div className="stack-sm" style={{ gap: 8, paddingTop: 2 }}>
                          {[...goal.statusHistory].reverse().map((h) => {
                            const label =
                              !h.from
                                ? 'Started'
                                : h.to === 'completed'
                                  ? 'Completed'
                                  : h.to === 'paused'
                                    ? 'Paused gently'
                                    : h.to === 'let_go'
                                      ? 'Let go'
                                      : 'Resumed';
                            return (
                              <div
                                key={h.id}
                                style={{
                                  paddingLeft: 12,
                                  borderLeft: '2px solid var(--border-strong)',
                                }}
                              >
                                <p className="text-xs text-muted">
                                  {formatShortDate(h.createdAt)} · {label}
                                </p>
                                {h.note && (
                                  <p className="text-xs text-secondary" style={{ marginTop: 2 }}>
                                    {h.note}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* PRINCIPLES SUB-TAB */}
      {subTab === 'principles' && (
        <div className="stack-md">
          <div className="row-between" style={{ flexWrap: 'wrap' }}>
            <p className="text-sm text-muted">
              Principles aren’t stone tablets. When you revise one, Stillwater preserves what you
              used to believe and why it changed.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setShowNewPrinciple(!showNewPrinciple)}
            >
              <Plus size={15} /> New principle
            </button>
          </div>

          {showNewPrinciple && (
            <form className="card stack-md" onSubmit={handleCreatePrinciple}>
              <h3>Record a personal principle</h3>
              <div className="field">
                <label className="field-label" htmlFor="prin-statement">
                  Principle statement
                </label>
                <textarea
                  id="prin-statement"
                  className="textarea"
                  style={{ minHeight: 70 }}
                  placeholder="Write it honestly in your own words..."
                  value={prinStatement}
                  onChange={(e) => setPrinStatement(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="prin-context">
                  Why this matters / what taught you this (optional)
                </label>
                <input
                  id="prin-context"
                  className="input"
                  placeholder="A quick note on where this belief came from"
                  value={prinContext}
                  onChange={(e) => setPrinContext(e.target.value)}
                />
              </div>
              <div className="row-wrap" style={{ gap: 10 }}>
                <div className="field" style={{ flex: 1, minWidth: 160 }}>
                  <label className="field-label" htmlFor="prin-area">
                    Life area
                  </label>
                  <select
                    id="prin-area"
                    className="select"
                    value={prinAreaId}
                    onChange={(e) => setPrinAreaId(e.target.value)}
                  >
                    <option value="">Any area</option>
                    {activeAreas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field" style={{ flex: 1, minWidth: 160 }}>
                  <label className="field-label" htmlFor="prin-status">
                    Status
                  </label>
                  <select
                    id="prin-status"
                    className="select"
                    value={prinStatus}
                    onChange={(e) => setPrinStatus(e.target.value as PrincipleStatus)}
                  >
                    <option value="active">Living by this</option>
                    <option value="questioning">Still questioning</option>
                  </select>
                </div>
              </div>
              <div className="row">
                <button type="submit" className="btn btn-primary btn-sm">
                  Save principle
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowNewPrinciple(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {data.principles.length === 0 ? (
            <div className="card-quiet empty-state">
              <p className="text-sm">
                No principles written down yet. Start with one small truth you’ve earned through
                experience.
              </p>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setShowNewPrinciple(true)}
              >
                <Plus size={14} /> Write your first principle
              </button>
            </div>
          ) : (
            principleGroups.map((group) => {
              const list = data.principles.filter((p) => p.status === group.status);
              if (list.length === 0) return null;
              return (
                <section key={group.status} className="stack-sm">
                  <span className="section-label">{group.label}</span>
                  <div className="stack-md">
                    {list.map((p) => {
                      const area = p.lifeAreaId ? areaMap.get(p.lifeAreaId) : undefined;
                      const historyOpen = Boolean(expandedHistory[p.id]);
                      const isEditingMeta = editingPrinId === p.id;
                      return (
                        <article key={p.id} className="card stack-sm">
                          <div className="row-between" style={{ flexWrap: 'wrap', gap: 6 }}>
                            <div className="row-wrap" style={{ gap: 6 }}>
                              {p.status === 'questioning' && (
                                <span className="pill pill-warm">Questioning</span>
                              )}
                              {area && (
                                <span className="pill">
                                  <span
                                    className="pill-dot"
                                    style={{ backgroundColor: area.color }}
                                  />
                                  {area.name}
                                </span>
                              )}
                              <span className="text-xs text-muted">
                                {p.revisions.length}{' '}
                                {p.revisions.length === 1 ? 'version' : 'versions'}
                              </span>
                            </div>
                            <div className="row" style={{ gap: 2 }}>
                              <button
                                type="button"
                                className="icon-btn"
                                style={{ width: 28, height: 28 }}
                                title="Edit note or life area"
                                aria-label="Edit principle details"
                                onClick={() => startEditPrinMeta(p)}
                              >
                                <Edit3 size={13} />
                              </button>
                              <button
                                type="button"
                                className="icon-btn"
                                style={{ width: 28, height: 28 }}
                                title="Delete principle"
                                onClick={() => removePrinciple(p.id)}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>

                          <p
                            className="font-serif"
                            style={{ fontSize: '1.16rem', lineHeight: 1.48 }}
                          >
                            “{p.statement}”
                          </p>

                          {isEditingMeta ? (
                            <div className="stack-sm">
                              <input
                                className="input"
                                placeholder="Why this matters / context"
                                value={editPrinContext}
                                onChange={(e) => setEditPrinContext(e.target.value)}
                              />
                              <select
                                aria-label="Edit principle life area"
                                className="select"
                                value={editPrinAreaId}
                                onChange={(e) => setEditPrinAreaId(e.target.value)}
                              >
                                <option value="">Any area</option>
                                {activeAreas.map((a) => (
                                  <option key={a.id} value={a.id}>
                                    {a.name}
                                  </option>
                                ))}
                              </select>
                              <div className="row">
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => saveEditPrinMeta(p.id)}
                                >
                                  Save details
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => setEditingPrinId(null)}
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            p.context && <p className="text-sm text-muted">{p.context}</p>
                          )}

                          <div className="row-wrap" style={{ marginTop: 4 }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openReviseModal(p)}
                            >
                              Revise & record why
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() =>
                                openReflectWithPrompt({
                                  kind: 'principle',
                                  title: 'Question a principle',
                                  mode: 'thinking_partner',
                                  starterPrompt: `Challenge this personal principle thoughtfully:\n\n"${p.statement}"\n${p.context ? `My context: ${p.context}\n` : ''}\nWhere might this principle serve me well, and where could it be outdated, overly rigid, or hiding a blind spot?`,
                                  autoSend: true,
                                })
                              }
                            >
                              <MessageCircle size={13} /> Question with AI
                            </button>
                            {p.revisions.length > 0 && (
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() =>
                                  setExpandedHistory((prev) => ({
                                    ...prev,
                                    [p.id]: !prev[p.id],
                                  }))
                                }
                              >
                                <History size={13} />
                                {historyOpen ? 'Hide history' : 'History'}
                              </button>
                            )}
                          </div>

                          {historyOpen && (
                            <div
                              className="stack-sm"
                              style={{
                                marginTop: 8,
                                paddingTop: 12,
                                borderTop: '1px solid var(--border)',
                              }}
                            >
                              <span className="text-xs text-muted" style={{ fontWeight: 600 }}>
                                Evolution history
                              </span>
                              {[...p.revisions].reverse().map((rev, idx) => (
                                <div
                                  key={rev.id}
                                  style={{
                                    paddingLeft: 12,
                                    borderLeft: '2px solid var(--border-strong)',
                                  }}
                                >
                                  <p className="text-xs text-muted">
                                    {formatShortDate(rev.createdAt)}
                                    {idx === 0 ? ' (current)' : ''}
                                  </p>
                                  <p className="font-serif" style={{ fontSize: '0.98rem' }}>
                                    “{rev.statement}”
                                  </p>
                                  <p className="text-xs text-secondary">{rev.reason}</p>
                                </div>
                              ))}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}
        </div>
      )}

      {/* LIFE AREAS SUB-TAB */}
      {subTab === 'areas' && (
        <div className="stack-md">
          <div className="row-between" style={{ flexWrap: 'wrap' }}>
            <p className="text-sm text-muted">
              Rename, customize, add, or archive areas anytime to fit your real life.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                setEditingArea({ name: '', description: '', color: AREA_COLORS[0] })
              }
            >
              <Plus size={15} /> Add life area
            </button>
          </div>

          {editingArea && (
            <form className="card stack-md" onSubmit={handleSaveArea}>
              <h3>{editingArea.id ? 'Edit life area' : 'New life area'}</h3>
              <div className="field">
                <label className="field-label" htmlFor="area-name">
                  Name
                </label>
                <input
                  id="area-name"
                  className="input"
                  value={editingArea.name}
                  onChange={(e) => setEditingArea({ ...editingArea, name: e.target.value })}
                  required
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="area-desc">
                  Short description
                </label>
                <input
                  id="area-desc"
                  className="input"
                  value={editingArea.description}
                  onChange={(e) => setEditingArea({ ...editingArea, description: e.target.value })}
                />
              </div>
              <div className="row-wrap">
                {AREA_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Select color ${c}`}
                    onClick={() => setEditingArea({ ...editingArea, color: c })}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: '50%',
                      border:
                        editingArea.color === c ? '2px solid var(--text)' : '2px solid transparent',
                      backgroundColor: c,
                      padding: 0,
                    }}
                  />
                ))}
              </div>
              <div className="row">
                <button type="submit" className="btn btn-primary btn-sm">
                  Save area
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setEditingArea(null)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="stack-sm">
            {data.lifeAreas.map((area) => {
              const goalCount = data.goals.filter(
                (g) => g.lifeAreaId === area.id && g.status === 'active'
              ).length;
              const entryCount = data.entries.filter((e) => e.lifeAreaId === area.id).length;

              return (
                <div
                  key={area.id}
                  className="card row-between"
                  style={{ opacity: area.archived ? 0.58 : 1, flexWrap: 'wrap' }}
                >
                  <div className="row" style={{ gap: 12, alignItems: 'flex-start', flex: 1 }}>
                    <span
                      style={{
                        width: 12,
                        height: 12,
                        borderRadius: '50%',
                        backgroundColor: area.color,
                        marginTop: 7,
                        flexShrink: 0,
                      }}
                    />
                    <div className="stack-sm" style={{ gap: 2 }}>
                      <span style={{ fontWeight: 600 }}>
                        {area.name}{' '}
                        {area.archived && <span className="text-xs text-muted">(archived)</span>}
                      </span>
                      {area.description && (
                        <p className="text-sm text-muted">{area.description}</p>
                      )}
                      <p className="text-xs text-muted">
                        {goalCount} active {goalCount === 1 ? 'goal' : 'goals'} · {entryCount}{' '}
                        {entryCount === 1 ? 'entry' : 'entries'}
                      </p>
                    </div>
                  </div>
                  <div className="row">
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() =>
                        setEditingArea({
                          id: area.id,
                          name: area.name,
                          description: area.description,
                          color: area.color,
                        })
                      }
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => toggleArchiveArea(area)}
                    >
                      {area.archived ? 'Restore' : 'Archive'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Goal Status Change Modal */}
      {statusModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-panel" style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <h3>
                {statusModal.target === 'completed'
                  ? 'Mark goal complete'
                  : statusModal.target === 'paused'
                    ? 'Pause gently'
                    : statusModal.target === 'let_go'
                      ? 'Let go of this goal'
                      : 'Resume goal'}
              </h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setStatusModal(null)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <p className="text-sm text-secondary">
                <strong>{statusModal.goal.title}</strong>
              </p>
              <div className="field">
                <label className="field-label" htmlFor="status-note">
                  What changed? (Saved to your Life Timeline)
                </label>
                <textarea
                  id="status-note"
                  className="textarea"
                  placeholder="Changing direction after reflection is growth, not failure..."
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setStatusModal(null)}
              >
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={confirmStatusChange}>
                Save change
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Revise Principle Modal */}
      {revising && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <form className="modal-panel" style={{ maxWidth: 500 }} onSubmit={handleConfirmRevision}>
            <div className="modal-header">
              <h3>Revise principle</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setRevising(null)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <p className="text-xs text-muted">
                Previous version stays safely in your history:
                <br />
                <em>“{revising.statement}”</em>
              </p>
              <div className="field">
                <label className="field-label" htmlFor="rev-statement">
                  Updated wording
                </label>
                <textarea
                  id="rev-statement"
                  className="textarea"
                  value={revStatement}
                  onChange={(e) => setRevStatement(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="rev-reason">
                  What changed your mind?
                </label>
                <textarea
                  id="rev-reason"
                  className="textarea"
                  style={{ minHeight: 72 }}
                  placeholder="What experience or insight led to this revision?"
                  value={revReason}
                  onChange={(e) => setRevReason(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="rev-status">
                  Status
                </label>
                <select
                  id="rev-status"
                  className="select"
                  value={revStatus}
                  onChange={(e) => setRevStatus(e.target.value as PrincipleStatus)}
                >
                  <option value="active">Living by this</option>
                  <option value="questioning">Still questioning</option>
                  <option value="retired">Retired (keep in history)</option>
                </select>
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-ghost" onClick={() => setRevising(null)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save revision
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
