import { useState } from 'react';
import { ArrowLeft, ArrowRight, ClipboardPaste, Copy, Sparkles } from 'lucide-react';
import { useApp } from '../state/AppContext';
import { buildOnboardingInterviewPrompt } from '../services/contextBuilder';
import { parseProposals } from '../services/proposalParser';
import {
  FOUNDING_STATEMENT,
  type CurrencyCode,
  type ThemePreference,
} from '../types/models';
import { CURRENCY_OPTIONS, getCurrencySymbol } from '../utils/currency';
import { safeCopyText } from '../utils/idAndDate';
import { BrandMark } from './BrandMark';

const PRINCIPLE_IDEAS = [
  'A pause is not a failure — returning gently matters more than never stopping.',
  'Protect a calm morning before reacting to other people’s urgency.',
  'Spend money intentionally on peace of mind, health, and people I love.',
];

export function WelcomeOnboarding({ isReopened = false }: { isReopened?: boolean }) {
  const {
    data,
    secrets,
    completeOnboarding,
    finishGuidedOnboarding,
    closeReopenedOnboarding,
    importExternalAIReply,
    updateSettings,
    setActiveTab,
    showToast,
  } = useApp();

  const [mode, setMode] = useState<'welcome' | 'guided' | 'ai'>('welcome');
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);

  // Path A state (all optional & light)
  const [userName, setUserName] = useState(data.settings.userName ?? '');
  const [theme, setTheme] = useState<ThemePreference>(data.settings.theme);
  const [currency, setCurrency] = useState<CurrencyCode>(data.finance.currency);
  const [selectedAreas, setSelectedAreas] = useState<string[]>([]);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalWhy, setGoalWhy] = useState('');
  const [principleText, setPrincipleText] = useState('');
  const [principleContext, setPrincipleContext] = useState('');
  const [income, setIncome] = useState('');
  const [needs, setNeeds] = useState('');
  const [safeCash, setSafeCash] = useState('');
  const [geminiKey, setGeminiKey] = useState(secrets.geminiApiKey);

  // Path B state ("Set up by talking to AI")
  const [aiPaste, setAiPaste] = useState('');
  const [aiError, setAiError] = useState<string | null>(null);

  const sym = getCurrencySymbol(currency);
  const activeAreas = data.lifeAreas.filter((a) => !a.archived);

  const toggleArea = (id: string) => {
    setSelectedAreas((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : prev
    );
  };

  const handleFinishGuided = async () => {
    setBusy(true);
    try {
      await finishGuidedOnboarding({
        userName: userName.trim() || undefined,
        theme,
        currency,
        firstGoal: goalTitle.trim()
          ? {
              title: goalTitle.trim(),
              why: goalWhy.trim(),
              lifeAreaId: selectedAreas[0],
            }
          : undefined,
        firstPrinciple: principleText.trim()
          ? {
              statement: principleText.trim(),
              context: principleContext.trim(),
              lifeAreaId: selectedAreas[0],
            }
          : undefined,
        financeStarter: {
          monthlyIncome: Number(income) > 0 ? Number(income) : undefined,
          monthlyNeeds: Number(needs) > 0 ? Number(needs) : undefined,
          emergencyFundCurrent: Number(safeCash) > 0 ? Number(safeCash) : undefined,
        },
        geminiApiKey: geminiKey.trim() || undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCopyInterview = async () => {
    const prompt = buildOnboardingInterviewPrompt(data);
    const ok = await safeCopyText(prompt);
    showToast(
      ok
        ? 'Starter interview copied — paste into ChatGPT, Gemini, or Claude.'
        : 'Could not copy automatically.'
    );
  };

  const handleImportAISetup = async () => {
    const trimmed = aiPaste.trim();
    if (!trimmed) return;
    setAiError(null);
    const preview = parseProposals(trimmed);
    if (preview.proposals.length === 0) {
      setAiError(
        'No Stillwater update cards found in that reply. Ask the AI to finish with the stillwater-proposals code block, then paste it again.'
      );
      return;
    }
    setBusy(true);
    try {
      await finishGuidedOnboarding({ userName: userName.trim() || undefined, theme, currency });
      await importExternalAIReply(trimmed, 'adaptive', null);
      setActiveTab('reflect');
      showToast(
        `Found ${preview.proposals.length} setup cards — review and tap Approve all!`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleThemePick = (next: ThemePreference) => {
    setTheme(next);
    updateSettings({ theme: next });
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px 18px',
        backgroundColor: 'var(--bg)',
      }}
    >
      <div
        className="card-warm"
        style={{
          width: '100%',
          maxWidth: 540,
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
          padding: '28px 24px',
        }}
      >
        {/* Top brand row */}
        <div className="row-between">
          <div className="row" style={{ gap: 10 }}>
            <BrandMark size={32} />
            <span className="font-serif" style={{ fontSize: '1.42rem' }}>
              Stillwater
            </span>
          </div>
          {mode === 'guided' && (
            <span className="text-xs text-muted">Step {step} of 4</span>
          )}
          {isReopened && mode === 'welcome' && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={closeReopenedOnboarding}>
              Close
            </button>
          )}
        </div>

        {/* WELCOME SCREEN */}
        {mode === 'welcome' && (
          <>
            <h1 style={{ fontSize: 'clamp(1.5rem, 4vw, 1.9rem)' }}>
              A quiet home for your life’s direction.
            </h1>

            <blockquote
              className="font-serif"
              style={{
                margin: 0,
                paddingLeft: 16,
                borderLeft: '2px solid var(--accent-warm)',
                color: 'var(--text-secondary)',
                fontSize: '1.05rem',
                lineHeight: 1.62,
                fontStyle: 'italic',
              }}
            >
              “{FOUNDING_STATEMENT}”
            </blockquote>

            <p className="text-sm text-muted" style={{ lineHeight: 1.6 }}>
              No streaks, no guilt, no heavy forms. Everything stays private on your device.
            </p>

            <div className="stack-sm">
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={() => {
                  setStep(1);
                  setMode('guided');
                }}
              >
                <Sparkles size={16} />
                Let’s Start (2-min guided setup)
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={() => setMode('ai')}
              >
                <ClipboardPaste size={16} />
                Set up by talking to AI
              </button>
            </div>

            <div
              className="row-wrap"
              style={{ justifyContent: 'center', gap: 14, paddingTop: 4 }}
            >
              {isReopened ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={closeReopenedOnboarding}
                >
                  Return to Stillwater
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={busy}
                    onClick={() => completeOnboarding(true)}
                  >
                    Explore with sample data
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={busy}
                    onClick={() => completeOnboarding(false)}
                  >
                    Skip — start blank
                  </button>
                </>
              )}
            </div>
          </>
        )}

        {/* PATH A: 4-STEP LIGHT GUIDED SETUP */}
        {mode === 'guided' && (
          <>
            <div className="progress-track" style={{ height: 6 }}>
              <div className="progress-fill" style={{ width: `${(step / 4) * 100}%` }} />
            </div>

            {step === 1 && (
              <div className="stack-md">
                <div>
                  <h2>Make it yours</h2>
                  <p className="text-sm text-muted">Everything here is optional.</p>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="onb-name">
                    What should Stillwater call you?
                  </label>
                  <input
                    id="onb-name"
                    className="input"
                    placeholder="Your first name (optional)"
                    value={userName}
                    onChange={(e) => setUserName(e.target.value)}
                  />
                </div>

                <div className="field">
                  <span className="field-label">Look & feel</span>
                  <div className="segmented" style={{ alignSelf: 'flex-start' }}>
                    <button
                      type="button"
                      className={`segmented-btn ${theme === 'light' ? 'active' : ''}`}
                      onClick={() => handleThemePick('light')}
                    >
                      Warm Paper
                    </button>
                    <button
                      type="button"
                      className={`segmented-btn ${theme === 'dark' ? 'active' : ''}`}
                      onClick={() => handleThemePick('dark')}
                    >
                      Evening Ink
                    </button>
                  </div>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="onb-currency">
                    Currency for Finances
                  </label>
                  <select
                    id="onb-currency"
                    className="select"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                  >
                    {CURRENCY_OPTIONS.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="stack-md">
                <div>
                  <h2>Your current season</h2>
                  <p className="text-sm text-muted">
                    Pick 1–3 areas that matter most right now, and one focus for Today.
                  </p>
                </div>

                <div className="pill-row">
                  {activeAreas.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      className={`pill ${selectedAreas.includes(a.id) ? 'active' : ''}`}
                      onClick={() => toggleArea(a.id)}
                    >
                      <span className="pill-dot" style={{ backgroundColor: a.color }} />
                      {a.name}
                    </button>
                  ))}
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="onb-goal">
                    One goal you care about right now (optional)
                  </label>
                  <input
                    id="onb-goal"
                    className="input"
                    placeholder="e.g. Build a steadier sleep routine"
                    value={goalTitle}
                    onChange={(e) => setGoalTitle(e.target.value)}
                  />
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="onb-goal-why">
                    Why does it matter to you? (optional)
                  </label>
                  <input
                    id="onb-goal-why"
                    className="input"
                    placeholder="A quick reminder for future you"
                    value={goalWhy}
                    onChange={(e) => setGoalWhy(e.target.value)}
                  />
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="stack-md">
                <div>
                  <h2>One guiding principle</h2>
                  <p className="text-sm text-muted">
                    What’s one lesson life has taught you that you never want to forget?
                  </p>
                </div>

                <textarea
                  className="textarea"
                  style={{ minHeight: 82 }}
                  placeholder="Write it in your own words (or tap an idea below to adapt)..."
                  value={principleText}
                  onChange={(e) => setPrincipleText(e.target.value)}
                />

                <div className="stack-sm" style={{ gap: 6 }}>
                  <span className="text-xs text-muted">Gentle starters (tap to fill):</span>
                  {PRINCIPLE_IDEAS.map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{
                        justifyContent: 'flex-start',
                        textAlign: 'left',
                        whiteSpace: 'normal',
                        height: 'auto',
                        padding: '7px 10px',
                        border: '1px solid var(--border)',
                      }}
                      onClick={() => setPrincipleText(idea)}
                    >
                      “{idea}”
                    </button>
                  ))}
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="onb-prin-ctx">
                    Where did you learn this? (optional)
                  </label>
                  <input
                    id="onb-prin-ctx"
                    className="input"
                    placeholder="Short note (optional)"
                    value={principleContext}
                    onChange={(e) => setPrincipleContext(e.target.value)}
                  />
                </div>
              </div>
            )}

            {step === 4 && (
              <div className="stack-md">
                <div>
                  <h2>Quick Money Pulse & AI</h2>
                  <p className="text-sm text-muted">
                    Completely optional — you can fill or change these anytime in Finances and
                    Settings.
                  </p>
                </div>

                <div className="stat-grid">
                  <div className="field">
                    <label className="field-label" htmlFor="onb-income">
                      Monthly Income ({sym})
                    </label>
                    <input
                      id="onb-income"
                      type="number"
                      min={0}
                      className="input"
                      placeholder="Optional"
                      value={income}
                      onChange={(e) => setIncome(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="onb-needs">
                      Monthly Needs ({sym})
                    </label>
                    <input
                      id="onb-needs"
                      type="number"
                      min={0}
                      className="input"
                      placeholder="Optional"
                      value={needs}
                      onChange={(e) => setNeeds(e.target.value)}
                    />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="onb-cash">
                      Safe Cash ({sym})
                    </label>
                    <input
                      id="onb-cash"
                      type="number"
                      min={0}
                      className="input"
                      placeholder="Optional"
                      value={safeCash}
                      onChange={(e) => setSafeCash(e.target.value)}
                    />
                  </div>
                </div>

                <div className="field">
                  <label className="field-label" htmlFor="onb-gemini">
                    Free Gemini API Key (optional)
                  </label>
                  <input
                    id="onb-gemini"
                    type="password"
                    className="input"
                    placeholder="AIza... (or skip and use Copy & Paste anytime)"
                    value={geminiKey}
                    onChange={(e) => setGeminiKey(e.target.value)}
                    autoComplete="off"
                  />
                  <span className="field-hint">
                    Saved only on this device. You can always use ChatGPT or Gemini for free with
                    Copy Context &amp; Paste AI Updates.
                  </span>
                </div>
              </div>
            )}

            {/* Navigation buttons */}
            <div className="row-between" style={{ paddingTop: 6 }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => (step === 1 ? setMode('welcome') : setStep(step - 1))}
              >
                <ArrowLeft size={14} /> Back
              </button>

              <div className="row">
                {step < 4 ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setStep(step + 1)}
                    >
                      Skip
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setStep(step + 1)}
                    >
                      Next <ArrowRight size={14} />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={handleFinishGuided}
                  >
                    Enter Stillwater <ArrowRight size={15} />
                  </button>
                )}
              </div>
            </div>
          </>
        )}

        {/* PATH B: SET UP BY TALKING TO AI */}
        {mode === 'ai' && (
          <div className="stack-md">
            <div>
              <h2>Set up by talking to AI</h2>
              <p className="text-sm text-muted">
                No forms! Have a relaxed 2-minute chat in ChatGPT, Gemini, or Claude, then paste the
                final reply back here.
              </p>
            </div>

            <div className="card-quiet stack-sm">
              <p className="text-sm text-secondary">
                <strong>Step 1:</strong> Copy our short 5-question starter interview and paste it
                into your favorite AI app.
              </p>
              <div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopyInterview}>
                  <Copy size={14} /> Copy Starter Interview
                </button>
              </div>
            </div>

            <div className="field">
              <label className="field-label" htmlFor="onb-ai-paste">
                Step 2: Paste the AI’s final reply here
              </label>
              <textarea
                id="onb-ai-paste"
                className="textarea"
                style={{ minHeight: 130 }}
                placeholder="Paste the AI's final reply (including its stillwater-proposals code block)..."
                value={aiPaste}
                onChange={(e) => {
                  setAiPaste(e.target.value);
                  if (aiError) setAiError(null);
                }}
              />
            </div>

            {aiError && (
              <p className="text-sm" style={{ color: 'var(--danger)' }}>
                {aiError}
              </p>
            )}

            <div className="row-between" style={{ flexWrap: 'wrap', gap: 8 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMode('welcome')}>
                <ArrowLeft size={14} /> Back
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={busy || !aiPaste.trim()}
                onClick={handleImportAISetup}
              >
                <ClipboardPaste size={14} /> Preview & Approve Setup
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
