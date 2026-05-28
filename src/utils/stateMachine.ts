/**
 * Lead lifecycle state machine.
 *
 * Encapsulates all valid status transitions in a single, declarative map.
 * Adding a new status or tweaking a transition is a one-line change here —
 * no scattered if-else chains anywhere in the codebase.
 *
 * Transition rules:
 *   NEW       → CONTACTED, LOST
 *   CONTACTED → QUALIFIED, LOST
 *   QUALIFIED → CONVERTED, LOST
 *   CONVERTED → (terminal — no further transitions)
 *   LOST      → (terminal — no further transitions)
 *
 * Design note:
 *   LOST is reachable from any non-terminal state so sales teams can mark
 *   a lead as lost at any point. CONVERTED is strictly terminal to preserve
 *   audit integrity.
 */

import { LeadStatus } from '@prisma/client';

/** Explicit transition map — the single source of truth for lifecycle rules. */
const ALLOWED_TRANSITIONS: Record<LeadStatus, LeadStatus[]> = {
  [LeadStatus.NEW]: [LeadStatus.CONTACTED, LeadStatus.LOST],
  [LeadStatus.CONTACTED]: [LeadStatus.QUALIFIED, LeadStatus.LOST],
  [LeadStatus.QUALIFIED]: [LeadStatus.CONVERTED, LeadStatus.LOST],
  [LeadStatus.CONVERTED]: [],
  [LeadStatus.LOST]: [],
};

/**
 * Returns true if transitioning `from` → `to` is permitted.
 *
 * @example
 *   isValidTransition('NEW', 'CONTACTED') // true
 *   isValidTransition('NEW', 'CONVERTED') // false
 */
export function isValidTransition(
  from: LeadStatus,
  to: LeadStatus,
): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

/**
 * Returns the list of states reachable from the given state.
 * Useful for API responses that hint at valid next actions.
 */
export function getAllowedTransitions(from: LeadStatus): LeadStatus[] {
  return ALLOWED_TRANSITIONS[from];
}

/**
 * Returns true if the status is terminal (no further transitions allowed).
 */
export function isTerminalStatus(status: LeadStatus): boolean {
  return ALLOWED_TRANSITIONS[status].length === 0;
}
