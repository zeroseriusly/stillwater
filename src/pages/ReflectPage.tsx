import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Compass,
  Copy,
  Edit3,
  History,
  KeyRound,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { SimpleMarkdown } from '../components/SimpleMarkdown';
import { useApp } from '../state/AppContext';
import {
  buildCopyablePrompt,
  buildResumePrompt,
  getModeDescription,
} from '../services/contextBuilder';
import { sendGeminiReflection } from '../services/gemini';
import { parseProposals } from '../services/proposalParser';
import { FOLLOW_UP_EXPORT_PROMPT } from '../services/proposalPrompt';
import type { AIMode, ChatMessage, ProposalType, ReflectionSession } from '../types/models';
import { createId, formatShortDate, nowIso, safeCopyText } from '../utils/idAndDate';

const AI_MODES: AIMode[] = ['adaptive', 'mentor', 'analyst', 'thinking_partner', 'planner'];

const PROPOSAL_TYPE_LABELS: Record<ProposalType, string> = {
  create_life_area: 'New Life Area',
  create_goal: 'New Goal',
  add_goal_step: 'Add Task',
  update_goal_status: 'Update Goal',
  create_principle: 'New Principle',
  revise_principle: 'Revise Principle',
  create_journal_entry: 'Journal Note',
  update_finance_cashflow: 'Update Cash Flow',
  update_protection_shield: 'Update Protection Shield',
  add_finance_account: 'Add Asset Account',
  add_finance_debt: 'Add Debt',
  add_recurring_bill: 'Add Recurring Bill',
  log_finance_decision: 'Financial Decision',
};

export function ReflectPage() {
  const {
    data,
    secrets,
    daysAway,
    setActiveTab,
    setSettingsOpen,
    pendingReflectIntent,
    clearPendingReflectIntent,
    saveReflectionSession,
    removeReflectionSession,
    applyProposal,
    applyAllPendingProposals,
    dismissProposal,
    importExternalAIReply,
    addEntry,
    showToast,
  } = useApp();

  const [activeSessionId, setActiveSessionId] = useState<string | null>(
    data.reflections[0]?.id ?? null
  );
  const [mode, setMode] = useState<AIMode>('adaptive');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSessions, setShowSessions] = useState(false);
  const [showTonePicker, setShowTonePicker] = useState(false);
  const [renamingSessionId, setRenamingSessionId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  // Paste AI Updates modal state
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteHint, setPasteHint] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const handledIntentRef = useRef(false);

  const activeSession = data.reflections.find((r) => r.id === activeSessionId) ?? null;
  const hasKey = Boolean(secrets.geminiApiKey.trim());

  const createAndSend = useCallback(
    async (
      sessionInput: ReflectionSession | null,
      userText: string,
      selectedMode: AIMode,
      meta?: { title?: string; kind?: ReflectionSession['kind'] }
    ) => {
      const trimmed = userText.trim();
      if (!trimmed) return;
      setError(null);

      const ts = nowIso();
      const userMessage: ChatMessage = {
        id: createId('msg'),
        role: 'user',
        content: trimmed,
        mode: selectedMode,
        createdAt: ts,
      };

      const session: ReflectionSession = sessionInput
        ? {
            ...sessionInput,
            mode: selectedMode,
            messages: [...sessionInput.messages, userMessage],
            updatedAt: ts,
          }
        : {
            id: createId('refl'),
            title: meta?.title || trimmed.slice(0, 42) + (trimmed.length > 42 ? '…' : ''),
            kind: meta?.kind || 'general',
            mode: selectedMode,
            messages: [userMessage],
            createdAt: ts,
            updatedAt: ts,
          };

      await saveReflectionSession(session);
      setActiveSessionId(session.id);
      setInput('');

      if (!secrets.geminiApiKey.trim()) {
        setError(
          'Your reflection is saved here. Add a free Gemini key in Settings for built-in replies, or use "Copy Context" + "Paste AI Updates" with ChatGPT or Gemini.'
        );
        return;
      }

      setSending(true);
      try {
        const reply = await sendGeminiReflection({
          apiKey: secrets.geminiApiKey,
          model: data.settings.geminiModel,
          data,
          mode: selectedMode,
          history: sessionInput ? sessionInput.messages : [],
          userMessage: trimmed,
        });

        const assistantMessage: ChatMessage = {
          id: createId('msg'),
          role: 'assistant',
          content: reply.text,
          mode: selectedMode,
          proposals: reply.proposals,
          createdAt: nowIso(),
        };

        await saveReflectionSession({
          ...session,
          messages: [...session.messages, assistantMessage],
          updatedAt: nowIso(),
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong reaching Gemini.');
      } finally {
        setSending(false);
      }
    },
    [data, saveReflectionSession, secrets.geminiApiKey]
  );

  // Handle cross-tab deep links (e.g. "Start Calm Resume Session" from Today)
  useEffect(() => {
    if (!pendingReflectIntent) {
      handledIntentRef.current = false;
      return;
    }
    if (handledIntentRef.current) return;
    handledIntentRef.current = true;

    const intent = pendingReflectIntent;
    clearPendingReflectIntent();
    setMode(intent.mode);

    if (intent.openPasteModal) {
      setPasteHint(null);
      setPasteModalOpen(true);
      if (intent.starterPrompt) setInput(intent.starterPrompt);
      return;
    }

    if (intent.autoSend && secrets.geminiApiKey.trim()) {
      createAndSend(null, intent.starterPrompt, intent.mode, {
        title: intent.title,
        kind: intent.kind,
      });
    } else {
      setActiveSessionId(null);
      setInput(intent.starterPrompt);
    }
  }, [clearPendingReflectIntent, createAndSend, pendingReflectIntent, secrets.geminiApiKey]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeSession?.messages.length, sending]);

  const handleCopyContext = async () => {
    const prompt = buildCopyablePrompt(data, mode, input.trim() || undefined);
    const ok = await safeCopyText(prompt);
    showToast(
      ok
        ? 'Context copied — paste into ChatGPT or Gemini, then paste updates back here.'
        : 'Could not copy automatically.'
    );
  };

  const handleCopyFollowUp = async () => {
    const ok = await safeCopyText(FOLLOW_UP_EXPORT_PROMPT);
    showToast(
      ok
        ? 'Follow-up ask copied — paste it at the end of your ChatGPT or Gemini chat.'
        : 'Could not copy automatically.'
    );
  };

  const handleImportPastedReply = async () => {
    const trimmed = pasteText.trim();
    if (!trimmed) return;
    setPasteHint(null);

    const preview = parseProposals(trimmed);
    if (preview.proposals.length === 0) {
      setPasteHint(
        'No formatted Stillwater updates were found in that text. Tap "Copy follow-up ask", send it to ChatGPT or Gemini, then paste its reply here—or save the text as a Journal note below.'
      );
      return;
    }

    const result = await importExternalAIReply(trimmed, mode, activeSessionId);
    setActiveSessionId(result.sessionId);
    setPasteText('');
    setPasteHint(null);
    setPasteModalOpen(false);
    showToast(
      `Found ${result.proposalCount} suggested ${result.proposalCount === 1 ? 'update' : 'updates'} — review and approve below.`
    );
  };

  const handleSavePastedAsJournal = async () => {
    const trimmed = pasteText.trim();
    if (!trimmed) return;
    await addEntry({ text: trimmed, kind: 'thought' });
    setPasteText('');
    setPasteHint(null);
    setPasteModalOpen(false);
  };

  const handleStarter = (
    kind: ReflectionSession['kind'],
    title: string,
    starterMode: AIMode,
    prompt: string
  ) => {
    setMode(starterMode);
    if (hasKey) {
      createAndSend(null, prompt, starterMode, { title, kind });
    } else {
      setActiveSessionId(null);
      setInput(prompt);
      showToast('Prompt ready below — tap Copy Context or add a free Gemini key.');
    }
  };

  const currentModeInfo = getModeDescription(mode);

  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <h1>Reflect</h1>
          <p className="page-subtitle">
            Think out loud with an honest partner. Nothing changes in your life records unless you
            tap Approve.
          </p>
        </div>

        <div className="row-wrap">
          {activeSession?.kind === 'finance' && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setActiveTab('finances')}
            >
              ← Back to Finances
            </button>
          )}
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            title="Copy your goals, notes, and principles to paste into ChatGPT, Gemini, or Claude"
            onClick={handleCopyContext}
          >
            <Copy size={14} /> Copy Context
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            title="Paste a reply from ChatGPT, Gemini, or Claude to approve suggested updates"
            onClick={() => {
              setPasteHint(null);
              setPasteModalOpen(true);
            }}
          >
            <ClipboardPaste size={14} /> Paste AI Updates
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowSessions(!showSessions)}
          >
            <History size={14} /> Past ({data.reflections.length})
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setActiveSessionId(null);
              setError(null);
            }}
          >
            <Plus size={14} /> New
          </button>
        </div>
      </header>

      {/* No API key gentle notice */}
      {!hasKey && (
        <div className="card-sage row-between" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div className="stack-sm" style={{ gap: 2, flex: 1, minWidth: 220 }}>
            <span style={{ fontWeight: 600, fontSize: '0.92rem' }}>
              Use built-in AI or your favorite AI app
            </span>
            <p className="text-sm text-secondary">
              Add a free Google Gemini key to chat right here, or use{' '}
              <strong>Copy Context</strong> + <strong>Paste AI Updates</strong> with ChatGPT or
              Gemini web.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setSettingsOpen(true)}
          >
            <KeyRound size={14} /> Add Free Key
          </button>
        </div>
      )}

      {/* Past sessions drawer */}
      {showSessions && (
        <div className="card stack-sm">
          <div className="row-between">
            <span className="section-label">Past reflections</span>
            <button
              type="button"
              className="icon-btn"
              style={{ width: 28, height: 28 }}
              onClick={() => setShowSessions(false)}
            >
              <X size={15} />
            </button>
          </div>
          {data.reflections.length === 0 ? (
            <p className="text-sm text-muted">No saved reflection sessions yet.</p>
          ) : (
            data.reflections.map((r) => (
              <div
                key={r.id}
                className="row-between"
                style={{
                  padding: '8px 10px',
                  borderRadius: 'var(--radius-sm)',
                  backgroundColor:
                    r.id === activeSessionId ? 'var(--accent-soft)' : 'transparent',
                }}
              >
                {renamingSessionId === r.id ? (
                  <div className="row" style={{ flex: 1, gap: 6 }}>
                    <input
                      className="input"
                      style={{ padding: '5px 8px', fontSize: '0.86rem' }}
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && renameDraft.trim()) {
                          saveReflectionSession({ ...r, title: renameDraft.trim() });
                          setRenamingSessionId(null);
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        if (renameDraft.trim()) {
                          saveReflectionSession({ ...r, title: renameDraft.trim() });
                        }
                        setRenamingSessionId(null);
                      }}
                    >
                      Save
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    style={{
                      border: 'none',
                      background: 'transparent',
                      textAlign: 'left',
                      flex: 1,
                      padding: 0,
                    }}
                    onClick={() => {
                      setActiveSessionId(r.id);
                      setMode(r.mode);
                      setShowSessions(false);
                    }}
                  >
                    <div style={{ fontWeight: 500, fontSize: '0.9rem' }}>{r.title}</div>
                    <div className="text-xs text-muted">
                      {formatShortDate(r.updatedAt)} · {r.messages.length} messages
                    </div>
                  </button>
                )}
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 28, height: 28 }}
                  onClick={() => {
                    setRenamingSessionId(r.id);
                    setRenameDraft(r.title);
                  }}
                  aria-label="Rename session"
                  title="Rename"
                >
                  <Edit3 size={13} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 28, height: 28 }}
                  onClick={() => {
                    removeReflectionSession(r.id);
                    if (activeSessionId === r.id) setActiveSessionId(null);
                  }}
                  aria-label="Delete session"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* AI Mode Selector (collapsed by default to keep screen calm) */}
      <div className="stack-sm" style={{ gap: 6 }}>
        <div className="row-wrap" style={{ gap: 8, alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowTonePicker(!showTonePicker)}
            aria-expanded={showTonePicker}
          >
            Tone: {currentModeInfo.label}
            {showTonePicker ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
          <span className="text-xs text-muted">{currentModeInfo.short}</span>
        </div>
        {showTonePicker && (
          <div className="pill-row">
            {AI_MODES.map((m) => (
              <button
                key={m}
                type="button"
                className={`pill ${mode === m ? 'active' : ''}`}
                onClick={() => {
                  setMode(m);
                  setShowTonePicker(false);
                }}
              >
                {getModeDescription(m).label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Guided Starters when starting fresh */}
      {!activeSession && (
        <section className="card-quiet stack-md">
          <span className="section-label">
            <Sparkles size={13} /> Guided starting points
          </span>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: 10,
            }}
          >
            <button
              type="button"
              className="card"
              style={{ textAlign: 'left', padding: '14px 16px' }}
              onClick={() =>
                handleStarter(
                  'resume',
                  'Resume where I left off',
                  'adaptive',
                  buildResumePrompt(data, daysAway)
                )
              }
            >
              <div className="row" style={{ gap: 7, fontWeight: 600, fontSize: '0.92rem' }}>
                <Compass size={15} color="var(--accent-warm)" />
                Resume where I left off
              </div>
              <p className="text-xs text-muted" style={{ marginTop: 4 }}>
                Reconnect calmly with your context and choose what to carry forward.
              </p>
            </button>

            <button
              type="button"
              className="card"
              style={{ textAlign: 'left', padding: '14px 16px' }}
              onClick={() =>
                handleStarter(
                  'periodic',
                  'Periodic life check-in',
                  'analyst',
                  'Help me do a calm life check-in based on my recent notes, goals, and principles. Where am I steady, where am I drifting, and what single adjustment would help most?'
                )
              }
            >
              <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>Periodic life check-in</div>
              <p className="text-xs text-muted" style={{ marginTop: 4 }}>
                Spot patterns, drift, and quiet wins without overwhelm.
              </p>
            </button>

            <button
              type="button"
              className="card"
              style={{ textAlign: 'left', padding: '14px 16px' }}
              onClick={() =>
                handleStarter(
                  'principle',
                  'Challenge a principle',
                  'thinking_partner',
                  'Review my current principles and pick one that might deserve questioning or updating based on my recent experiences. Ask me sharp, fair questions.'
                )
              }
            >
              <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>Challenge a principle</div>
              <p className="text-xs text-muted" style={{ marginTop: 4 }}>
                Test whether an old rule still fits the person you are becoming.
              </p>
            </button>

            <button
              type="button"
              className="card"
              style={{ textAlign: 'left', padding: '14px 16px' }}
              onClick={() =>
                handleStarter(
                  'decision',
                  'Think through a decision',
                  'mentor',
                  'I want to think through an important decision honestly. Help me separate facts from emotion, consider long-term consequences, and check it against my principles.'
                )
              }
            >
              <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>Think through a decision</div>
              <p className="text-xs text-muted" style={{ marginTop: 4 }}>
                Get direct, balanced perspective without surrendering your own judgment.
              </p>
            </button>
          </div>
        </section>
      )}

      {/* Conversation Stream */}
      {activeSession && (
        <div className="chat-stream">
          {activeSession.messages.map((msg) => {
            const pendingCount = (msg.proposals ?? []).filter((p) => p.status === 'pending').length;
            return (
              <div key={msg.id} className={`chat-bubble ${msg.role}`}>
                {msg.role === 'assistant' ? (
                  <>
                    <SimpleMarkdown content={msg.content} />
                    {msg.proposals && msg.proposals.length > 0 && (
                      <div className="stack-sm" style={{ marginTop: 12 }}>
                        {pendingCount >= 2 && (
                          <div className="row-between" style={{ paddingTop: 4 }}>
                            <span className="text-xs text-muted">
                              {pendingCount} suggested updates ready
                            </span>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => applyAllPendingProposals(activeSession.id, msg.id)}
                            >
                              <CheckCheck size={14} /> Approve all ({pendingCount})
                            </button>
                          </div>
                        )}
                        {msg.proposals.map((prop) => (
                          <div key={prop.id} className="proposal-card">
                            <span
                              className="text-xs"
                              style={{ fontWeight: 600, color: 'var(--accent)' }}
                            >
                              {PROPOSAL_TYPE_LABELS[prop.type] || 'Suggested update'}
                            </span>
                            <p className="text-sm">{prop.summary}</p>
                            {prop.status === 'pending' ? (
                              <div className="row">
                                <button
                                  type="button"
                                  className="btn btn-primary btn-sm"
                                  onClick={() => applyProposal(activeSession.id, msg.id, prop)}
                                >
                                  <Check size={14} /> Approve
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-ghost btn-sm"
                                  onClick={() =>
                                    dismissProposal(activeSession.id, msg.id, prop.id)
                                  }
                                >
                                  Dismiss
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-muted">
                                {prop.status === 'approved'
                                  ? '✓ Saved to your records'
                                  : 'Dismissed'}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <p style={{ whiteSpace: 'pre-wrap' }}>{msg.content}</p>
                )}
              </div>
            );
          })}

          {sending && (
            <div className="chat-bubble assistant text-muted text-sm">Thinking quietly...</div>
          )}
          <div ref={endRef} />
        </div>
      )}

      {error && (
        <div
          className="card"
          style={{
            borderColor: 'color-mix(in srgb, var(--accent-warm) 45%, var(--border))',
            fontSize: '0.9rem',
            color: 'var(--text-secondary)',
          }}
        >
          {error}
        </div>
      )}

      {/* Composer */}
      <form
        className="card stack-sm"
        onSubmit={(e) => {
          e.preventDefault();
          createAndSend(activeSession, input, mode);
        }}
      >
        <textarea
          className="textarea"
          style={{ minHeight: 80 }}
          placeholder={
            activeSession
              ? 'Reply honestly...'
              : 'Share what’s on your mind, what changed, or a decision you’re weighing...'
          }
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <div className="row-wrap">
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleCopyContext}>
              <Copy size={13} /> Copy context
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setPasteHint(null);
                setPasteModalOpen(true);
              }}
            >
              <ClipboardPaste size={13} /> Paste AI updates
            </button>
          </div>
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={sending || !input.trim()}
          >
            <Send size={14} /> {hasKey ? 'Reflect' : 'Save note'}
          </button>
        </div>
      </form>

      {/* Paste AI Updates Modal */}
      {pasteModalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Paste AI Updates"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPasteModalOpen(false);
          }}
        >
          <div className="modal-panel">
            <div className="modal-header">
              <h2>Paste AI Updates</h2>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setPasteModalOpen(false)}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <div className="modal-body">
              <div className="card-quiet stack-sm">
                <span className="section-label">How it works (2 simple steps)</span>
                <p className="text-sm text-secondary">
                  1. Reflect in ChatGPT, Gemini, or Claude (start with <strong>Copy Context</strong>
                  , or tap the button below at the end of any chat).
                </p>
                <p className="text-sm text-secondary">
                  2. Paste the AI’s reply below — Stillwater turns it into one-tap{' '}
                  <strong>Approve / Dismiss</strong> cards for Life Areas, Goals, Tasks, Principles,
                  and Journal notes.
                </p>
                <div style={{ marginTop: 4 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={handleCopyFollowUp}
                  >
                    <Copy size={13} /> Copy follow-up ask
                  </button>
                </div>
              </div>

              <div className="field">
                <label className="field-label" htmlFor="paste-ai-textarea">
                  Paste the reply from ChatGPT, Gemini, or Claude
                </label>
                <textarea
                  id="paste-ai-textarea"
                  className="textarea"
                  style={{ minHeight: 160 }}
                  placeholder="Paste the full reply from ChatGPT, Gemini, or Claude here..."
                  value={pasteText}
                  onChange={(e) => {
                    setPasteText(e.target.value);
                    if (pasteHint) setPasteHint(null);
                  }}
                />
              </div>

              {pasteHint && (
                <div
                  className="card stack-sm"
                  style={{
                    borderColor: 'color-mix(in srgb, var(--accent-warm) 45%, var(--border))',
                    padding: '12px 14px',
                  }}
                >
                  <p className="text-sm text-secondary">{pasteHint}</p>
                  <div className="row-wrap">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={handleCopyFollowUp}
                    >
                      <Copy size={13} /> Copy follow-up ask
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={handleSavePastedAsJournal}
                    >
                      Save as Journal note instead
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setPasteModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!pasteText.trim()}
                onClick={handleImportPastedReply}
              >
                <ClipboardPaste size={15} /> Find & Preview Updates
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
