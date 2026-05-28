/**
 * Unit tests — State Machine
 *
 * Tests every valid and invalid transition defined in the state machine.
 * These tests have zero external dependencies (no DB, no HTTP, no Redis).
 */

import {
  isValidTransition,
  getAllowedTransitions,
  isTerminalStatus,
} from '../../src/utils/stateMachine';
import { LeadStatus } from '@prisma/client';

describe('State Machine — isValidTransition()', () => {
  // ─── Valid transitions ──────────────────────────────────────────────────

  it('allows NEW → CONTACTED', () => {
    expect(isValidTransition(LeadStatus.NEW, LeadStatus.CONTACTED)).toBe(true);
  });

  it('allows NEW → LOST', () => {
    expect(isValidTransition(LeadStatus.NEW, LeadStatus.LOST)).toBe(true);
  });

  it('allows CONTACTED → QUALIFIED', () => {
    expect(isValidTransition(LeadStatus.CONTACTED, LeadStatus.QUALIFIED)).toBe(true);
  });

  it('allows CONTACTED → LOST', () => {
    expect(isValidTransition(LeadStatus.CONTACTED, LeadStatus.LOST)).toBe(true);
  });

  it('allows QUALIFIED → CONVERTED', () => {
    expect(isValidTransition(LeadStatus.QUALIFIED, LeadStatus.CONVERTED)).toBe(true);
  });

  it('allows QUALIFIED → LOST', () => {
    expect(isValidTransition(LeadStatus.QUALIFIED, LeadStatus.LOST)).toBe(true);
  });

  // ─── Invalid transitions ────────────────────────────────────────────────

  it('blocks NEW → CONVERTED (skipping steps)', () => {
    expect(isValidTransition(LeadStatus.NEW, LeadStatus.CONVERTED)).toBe(false);
  });

  it('blocks NEW → QUALIFIED (skipping steps)', () => {
    expect(isValidTransition(LeadStatus.NEW, LeadStatus.QUALIFIED)).toBe(false);
  });

  it('blocks CONTACTED → CONVERTED (skipping steps)', () => {
    expect(isValidTransition(LeadStatus.CONTACTED, LeadStatus.CONVERTED)).toBe(false);
  });

  it('blocks CONTACTED → NEW (backwards)', () => {
    expect(isValidTransition(LeadStatus.CONTACTED, LeadStatus.NEW)).toBe(false);
  });

  it('blocks LOST → NEW (terminal state)', () => {
    expect(isValidTransition(LeadStatus.LOST, LeadStatus.NEW)).toBe(false);
  });

  it('blocks LOST → CONTACTED (terminal state)', () => {
    expect(isValidTransition(LeadStatus.LOST, LeadStatus.CONTACTED)).toBe(false);
  });

  it('blocks CONVERTED → QUALIFIED (terminal state)', () => {
    expect(isValidTransition(LeadStatus.CONVERTED, LeadStatus.QUALIFIED)).toBe(false);
  });

  it('blocks CONVERTED → LOST (terminal state)', () => {
    expect(isValidTransition(LeadStatus.CONVERTED, LeadStatus.LOST)).toBe(false);
  });

  it('blocks QUALIFIED → NEW (backwards)', () => {
    expect(isValidTransition(LeadStatus.QUALIFIED, LeadStatus.NEW)).toBe(false);
  });
});

describe('State Machine — getAllowedTransitions()', () => {
  it('returns [CONTACTED, LOST] for NEW', () => {
    expect(getAllowedTransitions(LeadStatus.NEW)).toEqual([
      LeadStatus.CONTACTED,
      LeadStatus.LOST,
    ]);
  });

  it('returns [QUALIFIED, LOST] for CONTACTED', () => {
    expect(getAllowedTransitions(LeadStatus.CONTACTED)).toEqual([
      LeadStatus.QUALIFIED,
      LeadStatus.LOST,
    ]);
  });

  it('returns [CONVERTED, LOST] for QUALIFIED', () => {
    expect(getAllowedTransitions(LeadStatus.QUALIFIED)).toEqual([
      LeadStatus.CONVERTED,
      LeadStatus.LOST,
    ]);
  });

  it('returns [] for CONVERTED (terminal)', () => {
    expect(getAllowedTransitions(LeadStatus.CONVERTED)).toEqual([]);
  });

  it('returns [] for LOST (terminal)', () => {
    expect(getAllowedTransitions(LeadStatus.LOST)).toEqual([]);
  });
});

describe('State Machine — isTerminalStatus()', () => {
  it('returns true for CONVERTED', () => {
    expect(isTerminalStatus(LeadStatus.CONVERTED)).toBe(true);
  });

  it('returns true for LOST', () => {
    expect(isTerminalStatus(LeadStatus.LOST)).toBe(true);
  });

  it('returns false for NEW', () => {
    expect(isTerminalStatus(LeadStatus.NEW)).toBe(false);
  });

  it('returns false for CONTACTED', () => {
    expect(isTerminalStatus(LeadStatus.CONTACTED)).toBe(false);
  });

  it('returns false for QUALIFIED', () => {
    expect(isTerminalStatus(LeadStatus.QUALIFIED)).toBe(false);
  });
});
