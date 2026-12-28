import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Edit3,
  MessageCircle,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../state/AppContext';
import type { EntryKind, JournalEntry } from '../types/models';
import { formatMoney } from '../utils/currency';
import { formatMonthYear, formatShortDate } from '../utils/idAndDate';

const ENTRY_KINDS: Array<{ id: EntryKind; label: string }> = [
  { id: 'thought', label: 'Thought' },
  { id: 'decision', label: 'Decision' },
  { id: 'lesson', label: 'Lesson' },
  { id: 'struggle', label: 'Struggle' },
  { id: 'experience', label: 'Experience' },
  { id: 'recalibration', label: 'Recalibration' },
];

interface TimelineItem {
  id: string;
  date: string;
  monthKey: string;
  monthLabel: string;
  badge: string;
  title: string;
  body: string;
  meta?: string;
  tone: 'sage' | 'warm';
}

export function JournalPage() {
  const {
    data,
    addEntry,
    updateEntry,
    toggleEntryMilestone,
    removeEntry,
    addPrinciple,
    openReflectWithPrompt,
    showToast,
  } = useApp();

  const [view, setView] = useState<'entries' | 'timeline'>('entries');

  // Composer state
  const [text, setText] = useState('');
  const [kind, setKind] = useState<EntryKind | undefined>(undefined);
  const [showDetails, setShowDetails] = useState(false);
  const [lifeAreaId, setLifeAreaId] = useState('');
  const [goalId, setGoalId] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [isMilestone, setIsMilestone] = useState(false);

  // Filter / search state
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<EntryKind | 'all' | 'milestone'>('all');

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editKind, setEditKind] = useState<EntryKind | undefined>(undefined);
  const [editAreaId, setEditAreaId] = useState('');
  const [editGoalId, setEditGoalId] = useState('');
  const [editTagsRaw, setEditTagsRaw] = useState('');

  // Promote Lesson/Struggle to Principle modal state
  const [promotingEntry, setPromotingEntry] = useState<JournalEntry | null>(null);
  const [promoteStatement, setPromoteStatement] = useState('');
  const [promoteContext, setPromoteContext] = useState('');

  const areaMap = useMemo(() => new Map(data.lifeAreas.map((a) => [a.id, a])), [data.lifeAreas]);
  const goalMap = useMemo(() => new Map(data.goals.map((g) => [g.id, g])), [data.goals]);
  const activeAreas = useMemo(() => data.lifeAreas.filter((a) => !a.archived), [data.lifeAreas]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.entries.filter((e) => {
      if (kindFilter === 'milestone' && !e.isMilestone) return false;
      if (kindFilter !== 'all' && kindFilter !== 'milestone' && e.kind !== kindFilter) return false;
      if (!q) return true;
      return (
        e.text.toLowerCase().includes(q) ||
        e.tags.some((t) => t.toLowerCase().includes(q)) ||
        (e.kind ?? '').toLowerCase().includes(q)
      );
    });
  }, [data.entries, kindFilter, search]);

  // Life Timeline combines principle revisions, goal milestones, and meaningful entries
  const timelineGroups = useMemo(() => {
    const items: TimelineItem[] = [];

    for (const p of data.principles) {
      for (let i = 0; i < p.revisions.length; i++) {
        const rev = p.revisions[i];
        const prev = i > 0 ? p.revisions[i - 1] : null;
        items.push({
          id: `tl_rev_${rev.id}`,
          date: rev.createdAt,
          monthKey: rev.createdAt.slice(0, 7),
          monthLabel: formatMonthYear(rev.createdAt),
          badge: prev ? 'Principle Revised' : 'Principle Recorded',
          title: `“${rev.statement}”`,
          body: prev ? `Before: “${prev.statement}”\nWhy it evolved: ${rev.reason}` : rev.reason,
          tone: 'warm',
        });
      }
    }

    for (const g of data.goals) {
      for (const h of g.statusHistory) {
        if (h.to === 'active' && !h.from) continue;
        const label =
          h.to === 'completed'
            ? 'Goal Completed'
            : h.to === 'paused'
              ? 'Goal Paused'
              : h.to === 'let_go'
                ? 'Goal Let Go'
                : 'Goal Resumed';
        items.push({
          id: `tl_goal_${h.id}`,
          date: h.createdAt,
          monthKey: h.createdAt.slice(0, 7),
          monthLabel: formatMonthYear(h.createdAt),
          badge: label,
          title: g.title,
          body: h.note,
          tone: h.to === 'completed' ? 'sage' : 'warm',
        });
      }
    }

    for (const e of data.entries) {
      if (!e.isMilestone && e.kind !== 'decision' && e.kind !== 'lesson' && e.kind !== 'recalibration') {
        continue;
      }
      const area = e.lifeAreaId ? areaMap.get(e.lifeAreaId)?.name : undefined;
      items.push({
        id: `tl_entry_${e.id}`,
        date: e.createdAt,
        monthKey: e.createdAt.slice(0, 7),
        monthLabel: formatMonthYear(e.createdAt),
        badge: e.isMilestone
          ? 'Milestone'
          : e.kind
            ? e.kind.charAt(0).toUpperCase() + e.kind.slice(1)
            : 'Memory',
        title: e.text,
        body: '',
        meta: area,
        tone: e.isMilestone ? 'warm' : 'sage',
      });
    }

    for (const s of data.finance.snapshots) {
      items.push({
        id: `tl_snap_${s.id}`,
        date: s.createdAt,
        monthKey: s.createdAt.slice(0, 7),
        monthLabel: formatMonthYear(s.createdAt),
        badge: 'Net Worth Snapshot',
        title: formatMoney(s.netWorth, data.finance.currency),
        body: s.note,
        meta: `Assets ${formatMoney(s.assets, data.finance.currency)} · Debts ${formatMoney(s.debts, data.finance.currency)}`,
        tone: 'sage',
      });
    }

    for (const d of data.finance.decisions) {
      items.push({
        id: `tl_fdec_${d.id}`,
        date: d.createdAt,
        monthKey: d.createdAt.slice(0, 7),
        monthLabel: formatMonthYear(d.createdAt),
        badge: 'Financial Decision',
        title: d.amount ? `${d.title} (${formatMoney(d.amount, data.finance.currency)})` : d.title,
        body: d.outcome ? `${d.reasoning}\nOutcome: ${d.outcome}` : d.reasoning,
        tone: 'warm',
      });
    }

    items.sort((a, b) => b.date.localeCompare(a.date));

    const groups = new Map<string, { label: string; items: TimelineItem[] }>();
    for (const item of items) {
      if (!groups.has(item.monthKey)) {
        groups.set(item.monthKey, { label: item.monthLabel, items: [] });
      }
      groups.get(item.monthKey)!.items.push(item);
    }
    return Array.from(groups.entries());
  }, [areaMap, data.entries, data.finance.currency, data.finance.decisions, data.finance.snapshots, data.goals, data.principles]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const tags = tagsRaw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    await addEntry({
      text,
      kind,
      lifeAreaId: lifeAreaId || undefined,
      goalId: goalId || undefined,
      tags,
      isMilestone,
    });
    setText('');
    setKind(undefined);
    setLifeAreaId('');
    setGoalId('');
    setTagsRaw('');
    setIsMilestone(false);
    setShowDetails(false);
  };

  const startEdit = (entry: JournalEntry) => {
    setEditingId(entry.id);
    setEditText(entry.text);
    setEditKind(entry.kind);
    setEditAreaId(entry.lifeAreaId ?? '');
    setEditGoalId(entry.goalId ?? '');
    setEditTagsRaw(entry.tags.join(', '));
  };

  const saveEdit = async (entry: JournalEntry) => {
    if (!editText.trim()) return;
    const tags = editTagsRaw
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    await updateEntry({
      ...entry,
      text: editText.trim(),
      kind: editKind,
      lifeAreaId: editAreaId || undefined,
      goalId: editGoalId || undefined,
      tags,
    });
    setEditingId(null);
  };

  const handleSummarizePeriod = (label: string, items: TimelineItem[]) => {
    const bulletList = items
      .slice(0, 15)
      .map((it) => `- [${it.badge}] ${it.title}${it.body ? ` (${it.body.replace(/\n/g, ' ')})` : ''}`)
      .join('\n');

    openReflectWithPrompt({
      kind: 'timeline',
      title: `Story of ${label}`,
      mode: 'analyst',
      starterPrompt: `Look back at my life timeline for ${label}. Help me see the story of this period: what I prioritized, what shifted, any recurring patterns, and what seems worth carrying forward.\n\nRecorded events:\n${bulletList}`,
      autoSend: true,
    });
  };

  const openPromoteModal = (entry: JournalEntry) => {
    setPromotingEntry(entry);
    setPromoteStatement(entry.text);
    setPromoteContext(`Born from a journal ${entry.kind ?? 'note'} on ${formatShortDate(entry.createdAt)}`);
  };

  const handleSavePromotedPrinciple = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!promotingEntry || !promoteStatement.trim()) return;
    const normalized = promoteStatement.trim().toLowerCase();
    const exists = data.principles.some(
      (p) => p.status !== 'retired' && p.statement.trim().toLowerCase() === normalized
    );
    if (exists) {
      showToast('You already have this principle saved in Direction.');
      setPromotingEntry(null);
      return;
    }
    await addPrinciple({
      statement: promoteStatement.trim(),
      context: promoteContext.trim(),
      lifeAreaId: promotingEntry.lifeAreaId,
      status: 'active',
    });
    setPromotingEntry(null);
    showToast('Saved as a living principle in Direction.');
  };

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <h1>Journal & Memory</h1>
          <p className="page-subtitle">
            Record thoughts lightly today, and revisit the story of how you’ve grown over time.
          </p>
        </div>

        <div className="segmented" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'entries'}
            className={`segmented-btn ${view === 'entries' ? 'active' : ''}`}
            onClick={() => setView('entries')}
          >
            Entries
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'timeline'}
            className={`segmented-btn ${view === 'timeline' ? 'active' : ''}`}
            onClick={() => setView('timeline')}
          >
            Life Timeline
          </button>
        </div>
      </header>

      {view === 'entries' ? (
        <>
          {/* Quick Freeform Composer */}
          <form className="card stack-md" onSubmit={handleSave}>
            <textarea
              className="textarea"
              placeholder="Write freely — a thought, something you noticed, a mistake you learned from, or a choice you're proud of..."
              value={text}
              onChange={(e) => setText(e.target.value)}
            />

            <div className="pill-row">
              {ENTRY_KINDS.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  className={`pill ${kind === k.id ? 'active' : ''}`}
                  onClick={() => setKind(kind === k.id ? undefined : k.id)}
                >
                  {k.label}
                </button>
              ))}
              <button
                type="button"
                className={`pill ${isMilestone ? 'pill-warm' : ''}`}
                onClick={() => setIsMilestone(!isMilestone)}
              >
                <Star size={12} fill={isMilestone ? 'currentColor' : 'none'} />
                Milestone
              </button>
            </div>

            {showDetails && (
              <div className="stack-sm" style={{ paddingTop: 4 }}>
                <div className="row-wrap" style={{ gap: 10 }}>
                  <div className="field" style={{ flex: 1, minWidth: 160 }}>
                    <label className="field-label" htmlFor="entry-area">
                      Life area (optional)
                    </label>
                    <select
                      id="entry-area"
                      className="select"
                      value={lifeAreaId}
                      onChange={(e) => setLifeAreaId(e.target.value)}
                    >
                      <option value="">None</option>
                      {activeAreas.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field" style={{ flex: 1, minWidth: 160 }}>
                    <label className="field-label" htmlFor="entry-goal">
                      Linked goal (optional)
                    </label>
                    <select
                      id="entry-goal"
                      className="select"
                      value={goalId}
                      onChange={(e) => setGoalId(e.target.value)}
                    >
                      <option value="">None</option>
                      {data.goals.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="entry-tags">
                    Tags (comma separated, optional)
                  </label>
                  <input
                    id="entry-tags"
                    className="input"
                    placeholder="e.g. patience, career, family"
                    value={tagsRaw}
                    onChange={(e) => setTagsRaw(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div className="row-between">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowDetails(!showDetails)}
              >
                {showDetails ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                {showDetails ? 'Hide details' : 'Add area, goal or tags'}
              </button>
              <button type="submit" className="btn btn-primary btn-sm" disabled={!text.trim()}>
                Save entry
              </button>
            </div>
          </form>

          {/* Search & Filters */}
          <div className="stack-sm">
            <div style={{ position: 'relative' }}>
              <Search
                size={15}
                style={{
                  position: 'absolute',
                  left: 12,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                }}
              />
              <input
                type="search"
                className="input"
                style={{ paddingLeft: 36 }}
                placeholder="Search memories, lessons, or tags..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="pill-row">
              <button
                type="button"
                className={`pill ${kindFilter === 'all' ? 'active' : ''}`}
                onClick={() => setKindFilter('all')}
              >
                All
              </button>
              <button
                type="button"
                className={`pill ${kindFilter === 'milestone' ? 'pill-warm' : ''}`}
                onClick={() => setKindFilter('milestone')}
              >
                <Star size={12} /> Milestones
              </button>
              {ENTRY_KINDS.map((k) => (
                <button
                  key={k.id}
                  type="button"
                  className={`pill ${kindFilter === k.id ? 'active' : ''}`}
                  onClick={() => setKindFilter(k.id)}
                >
                  {k.label}
                </button>
              ))}
            </div>
          </div>

          {/* Entry List */}
          {filteredEntries.length === 0 ? (
            <div className="card-quiet empty-state">
              <p className="text-sm">
                {data.entries.length === 0
                  ? 'No journal entries yet. Even a single honest sentence is enough to begin.'
                  : 'No entries match your search or filter.'}
              </p>
            </div>
          ) : (
            <div className="stack-md">
              {filteredEntries.map((entry) => {
                const area = entry.lifeAreaId ? areaMap.get(entry.lifeAreaId) : undefined;
                const goal = entry.goalId ? goalMap.get(entry.goalId) : undefined;
                const isEditing = editingId === entry.id;

                return (
                  <article key={entry.id} className="card stack-sm">
                    <div className="row-between" style={{ flexWrap: 'wrap', gap: 6 }}>
                      <div className="row-wrap" style={{ gap: 6 }}>
                        <span className="text-xs text-muted">{formatShortDate(entry.createdAt)}</span>
                        {entry.kind && <span className="pill active">{entry.kind}</span>}
                        {entry.isMilestone && (
                          <span className="pill pill-warm">
                            <Star size={11} fill="currentColor" /> Milestone
                          </span>
                        )}
                        {area && (
                          <span className="pill">
                            <span className="pill-dot" style={{ backgroundColor: area.color }} />
                            {area.name}
                          </span>
                        )}
                        {goal && (
                          <span className="pill">
                            <Compass size={11} /> {goal.title}
                          </span>
                        )}
                      </div>

                      <div className="row" style={{ gap: 2 }}>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 30, height: 30 }}
                          title={entry.isMilestone ? 'Unmark milestone' : 'Mark as milestone'}
                          onClick={() => toggleEntryMilestone(entry.id)}
                        >
                          <Star
                            size={14}
                            fill={entry.isMilestone ? 'var(--accent-warm)' : 'none'}
                            color={entry.isMilestone ? 'var(--accent-warm)' : 'currentColor'}
                          />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 30, height: 30 }}
                          title="Edit entry"
                          onClick={() => startEdit(entry)}
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          style={{ width: 30, height: 30 }}
                          title="Delete entry"
                          onClick={() => removeEntry(entry.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="stack-sm">
                        <textarea
                          className="textarea"
                          value={editText}
                          onChange={(e) => setEditText(e.target.value)}
                        />
                        <div className="pill-row">
                          {ENTRY_KINDS.map((k) => (
                            <button
                              key={k.id}
                              type="button"
                              className={`pill ${editKind === k.id ? 'active' : ''}`}
                              onClick={() => setEditKind(editKind === k.id ? undefined : k.id)}
                            >
                              {k.label}
                            </button>
                          ))}
                        </div>
                        <div className="row-wrap" style={{ gap: 8 }}>
                          <select
                            aria-label="Edit life area"
                            className="select"
                            style={{ flex: 1, minWidth: 140, padding: '7px 10px', fontSize: '0.84rem' }}
                            value={editAreaId}
                            onChange={(e) => setEditAreaId(e.target.value)}
                          >
                            <option value="">No life area</option>
                            {activeAreas.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.name}
                              </option>
                            ))}
                          </select>
                          <select
                            aria-label="Edit linked goal"
                            className="select"
                            style={{ flex: 1, minWidth: 140, padding: '7px 10px', fontSize: '0.84rem' }}
                            value={editGoalId}
                            onChange={(e) => setEditGoalId(e.target.value)}
                          >
                            <option value="">No goal</option>
                            {data.goals.map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.title}
                              </option>
                            ))}
                          </select>
                        </div>
                        <input
                          className="input"
                          style={{ padding: '7px 10px', fontSize: '0.84rem' }}
                          placeholder="Tags (comma separated)"
                          value={editTagsRaw}
                          onChange={(e) => setEditTagsRaw(e.target.value)}
                        />
                        <div className="row">
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => saveEdit(entry)}
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setEditingId(null)}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.62 }}>{entry.text}</p>
                    )}

                    <div className="row-between" style={{ marginTop: 2, flexWrap: 'wrap', gap: 6 }}>
                      <div className="row-wrap" style={{ gap: 5 }}>
                        {entry.tags.map((t) => (
                          <span key={t} className="text-xs text-muted">
                            #{t}
                          </span>
                        ))}
                      </div>
                      <div className="row-wrap" style={{ gap: 4 }}>
                        {(entry.kind === 'lesson' || entry.kind === 'struggle') && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ padding: '4px 8px', fontSize: '0.79rem' }}
                            onClick={() => openPromoteModal(entry)}
                          >
                            <Compass size={13} /> Save as Principle
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ padding: '4px 8px', fontSize: '0.79rem' }}
                          onClick={() =>
                            openReflectWithPrompt({
                              kind: 'general',
                              title: 'Reflect on a journal note',
                              mode: 'thinking_partner',
                              starterPrompt: `Help me reflect more deeply on this entry from ${formatShortDate(entry.createdAt)}:\n\n"${entry.text}"\n\nWhat patterns, blind spots, or quiet lessons might I be missing?`,
                              autoSend: true,
                            })
                          }
                        >
                          <MessageCircle size={13} /> Reflect on this
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Life Timeline View */
        <div className="stack-md">
          {timelineGroups.length === 0 ? (
            <div className="card-quiet empty-state">
              <p className="text-sm">
                Your Life Timeline builds itself automatically as you record decisions, lessons,
                starred milestones, evolving principles, and goal shifts.
              </p>
            </div>
          ) : (
            timelineGroups.map(([monthKey, group]) => (
              <section key={monthKey} className="timeline-group">
                <div className="row-between" style={{ flexWrap: 'wrap' }}>
                  <h2>{group.label}</h2>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleSummarizePeriod(group.label, group.items)}
                  >
                    <Sparkles size={14} /> Summarize this period with AI
                  </button>
                </div>

                <div className="timeline-list">
                  {group.items.map((item) => (
                    <div
                      key={item.id}
                      className={`timeline-item ${item.tone === 'warm' ? 'warm' : ''}`}
                    >
                      <div className="card stack-sm" style={{ padding: '14px 16px' }}>
                        <div className="row-between" style={{ flexWrap: 'wrap', gap: 6 }}>
                          <span
                            className={`pill ${item.tone === 'warm' ? 'pill-warm' : 'active'}`}
                          >
                            {item.badge}
                          </span>
                          <span className="text-xs text-muted">
                            {formatShortDate(item.date)}
                            {item.meta ? ` · ${item.meta}` : ''}
                          </span>
                        </div>
                        <p
                          className={item.badge.startsWith('Principle') ? 'font-serif' : ''}
                          style={{
                            fontSize: item.badge.startsWith('Principle') ? '1.05rem' : '0.94rem',
                            lineHeight: 1.55,
                          }}
                        >
                          {item.title}
                        </p>
                        {item.body && (
                          <p
                            className="text-sm text-muted"
                            style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5 }}
                          >
                            {item.body}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      )}

      {/* Save as Principle Modal */}
      {promotingEntry && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Turn into a living principle"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPromotingEntry(null);
          }}
        >
          <form
            className="modal-panel"
            style={{ maxWidth: 480 }}
            onSubmit={handleSavePromotedPrinciple}
          >
            <div className="modal-header">
              <h3>Turn into a living principle</h3>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setPromotingEntry(null)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <div className="field">
                <label className="field-label" htmlFor="promote-statement">
                  Principle statement
                </label>
                <textarea
                  id="promote-statement"
                  className="textarea"
                  style={{ minHeight: 82 }}
                  placeholder="Distill this into one calm sentence you want to remember..."
                  value={promoteStatement}
                  onChange={(e) => setPromoteStatement(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="promote-context">
                  Where it came from (optional)
                </label>
                <input
                  id="promote-context"
                  className="input"
                  value={promoteContext}
                  onChange={(e) => setPromoteContext(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setPromotingEntry(null)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save Principle
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
