import type { AIProposal, ProposalType } from '../types/models';
import { createId } from '../utils/idAndDate';

const VALID_TYPES: ProposalType[] = [
  'create_life_area',
  'create_journal_entry',
  'add_goal_step',
  'update_goal_status',
  'revise_principle',
  'create_principle',
  'create_goal',
  'update_finance_cashflow',
  'update_protection_shield',
  'add_finance_account',
  'add_finance_debt',
  'add_recurring_bill',
  'log_finance_decision',
];

const PROPOSAL_BLOCK_REGEX = /```stillwater-proposals\s*([\s\S]*?)```/gi;
const GENERIC_JSON_BLOCK_REGEX = /```(?:json)?\s*([\s\S]*?)```/gi;

function extractProposalItems(jsonText: string): AIProposal[] {
  const found: AIProposal[] = [];
  try {
    const parsed = JSON.parse(jsonText.trim());
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.proposals)
        ? parsed.proposals
        : [];

    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const type = item.type as ProposalType;
      const summary = typeof item.summary === 'string' ? item.summary.trim() : '';
      const payload =
        item.payload && typeof item.payload === 'object'
          ? (item.payload as Record<string, unknown>)
          : {};

      if (VALID_TYPES.includes(type) && summary.length > 0) {
        found.push({
          id: createId('prop'),
          type,
          summary,
          status: 'pending',
          payload,
        });
      }
    }
  } catch {
    // Ignore malformed JSON gracefully while keeping readable text
  }
  return found;
}

/**
 * Extracts optional structured `stillwater-proposals` JSON blocks from an AI reply.
 * Falls back to checking generic ```json``` fenced blocks or raw pasted JSON if no
 * tagged block is present. Always removes parsed proposal blocks from displayed text
 * and never throws on malformed JSON.
 */
export function parseProposals(rawReply: string): {
  cleanText: string;
  proposals: AIProposal[];
} {
  const proposals: AIProposal[] = [];

  // 1. Primary: explicitly tagged ```stillwater-proposals``` blocks
  let hadTaggedBlock = false;
  let cleanText = rawReply.replace(PROPOSAL_BLOCK_REGEX, (_match, jsonBody: string) => {
    hadTaggedBlock = true;
    proposals.push(...extractProposalItems(jsonBody));
    return '';
  });

  // 2. Fallback: generic ```json``` fenced blocks that contain valid Stillwater proposals
  if (!hadTaggedBlock && proposals.length === 0) {
    cleanText = rawReply.replace(GENERIC_JSON_BLOCK_REGEX, (fullMatch, jsonBody: string) => {
      const items = extractProposalItems(jsonBody);
      if (items.length > 0) {
        proposals.push(...items);
        return '';
      }
      return fullMatch;
    });
  }

  // 3. Fallback: user pasted raw JSON array/object directly with no surrounding text
  if (proposals.length === 0) {
    const trimmed = rawReply.trim();
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      const rawItems = extractProposalItems(trimmed);
      if (rawItems.length > 0) {
        proposals.push(...rawItems);
        cleanText = 'Imported structured updates from your pasted AI reply.';
      }
    }
  }

  cleanText = cleanText.replace(/\n{3,}/g, '\n\n').trim();

  return { cleanText, proposals };
}
