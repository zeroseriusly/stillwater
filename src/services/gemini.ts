import type { AIMode, ChatMessage, StillwaterData } from '../types/models';
import { buildLifeContextSnapshot, getModeDescription } from './contextBuilder';
import { parseProposals } from './proposalParser';
import { PROPOSAL_FORMAT_INSTRUCTIONS } from './proposalPrompt';

const DEFAULT_MODEL = 'gemini-2.5-flash';

function buildSystemInstruction(data: StillwaterData, mode: AIMode): string {
  const modeInfo = getModeDescription(mode);
  const snapshot = buildLifeContextSnapshot(data);

  return `You are Stillwater, a calm, private thinking partner for whole-life reflection, direction, and continuity.

Current mode: ${modeInfo.label} — ${modeInfo.short}

Core philosophy and boundaries:
- Help the user remember what matters, notice drift gently, examine evolving principles, and return after breaks without guilt.
- Adapt naturally between Wise Mentor (thoughtful, direct, grounded, never preachy), Unbiased Analyst (distinguishes recorded facts, patterns, interpretations, and uncertainty), Thinking Partner (asks sharp, useful questions and challenges weak reasoning), and Planning Assistant (turns chosen priorities into small, realistic next steps).
- NEVER blindly validate everything the user says.
- NEVER present your interpretations as absolute facts.
- NEVER treat old goals or principles as permanently binding; evolving after reflection is healthy.
- NEVER frame an absence, pause, or untouched task as failure.
- NEVER take over the user's agency or make major life decisions for them.
- Keep responses calm, clear, concise, and free of hype or clutter.

User's current life context (from their local journal):
${snapshot}

${PROPOSAL_FORMAT_INSTRUCTIONS}`;
}

function formatFriendlyError(status: number, rawMessage?: string): string {
  if (status === 400 && rawMessage?.toLowerCase().includes('api key')) {
    return 'Your Gemini API key does not look valid. Double-check it in Settings and try again.';
  }
  if (status === 401 || status === 403) {
    return 'Access was refused for this Gemini key. Please make sure you copied the full key from Google AI Studio.';
  }
  if (status === 404) {
    return 'The selected Gemini model is not available right now. Try switching to another model in Settings.';
  }
  if (status === 429) {
    return 'You reached the temporary free usage limit for Gemini. Wait a minute and try again, or use the Copy Context button.';
  }
  if (status >= 500) {
    return 'Google Gemini is having a temporary hiccup. Please try again in a moment.';
  }
  return rawMessage || 'Could not reach Gemini right now. Check your internet connection or use the Copy Context button.';
}

export async function sendGeminiReflection(params: {
  apiKey: string;
  model?: string;
  data: StillwaterData;
  mode: AIMode;
  history: ChatMessage[];
  userMessage: string;
}): Promise<{ text: string; proposals: ReturnType<typeof parseProposals>['proposals'] }> {
  const apiKey = params.apiKey.trim();
  if (!apiKey) {
    throw new Error(
      'No Gemini API key is set yet. Add a free key in Settings, or use the Copy Context button to paste into ChatGPT or Gemini.'
    );
  }

  const model = params.model || DEFAULT_MODEL;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  const contents = [
    ...params.history.slice(-16).map((msg) => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    })),
    {
      role: 'user',
      parts: [{ text: params.userMessage }],
    },
  ];

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: buildSystemInstruction(params.data, params.mode) }],
        },
        contents,
        generationConfig: {
          temperature: 0.7,
        },
      }),
    });
  } catch {
    throw new Error(
      'Could not connect to Gemini. Check your internet connection, or use the Copy Context button.'
    );
  }

  const body = (await response.json().catch(() => null)) as {
    error?: { message?: string };
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  } | null;

  if (!response.ok) {
    throw new Error(formatFriendlyError(response.status, body?.error?.message));
  }

  const rawText =
    body?.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim() ?? '';

  if (!rawText) {
    throw new Error('Gemini returned an empty reply. Please try rephrasing your message.');
  }

  const { cleanText, proposals } = parseProposals(rawText);
  return { text: cleanText || rawText, proposals };
}

export async function testGeminiKey(
  apiKey: string,
  model: string = DEFAULT_MODEL
): Promise<{ ok: boolean; message: string }> {
  const key = apiKey.trim();
  if (!key) return { ok: false, message: 'Please paste a Gemini API key first.' };

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent`;

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: 'Reply with just the word Connected.' }] }],
        generationConfig: { maxOutputTokens: 16 },
      }),
    });
    const body = (await response.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;

    if (!response.ok) {
      return { ok: false, message: formatFriendlyError(response.status, body?.error?.message) };
    }
    return { ok: true, message: `Connected successfully using ${model}.` };
  } catch {
    return { ok: false, message: 'Network error — please check your internet connection.' };
  }
}
