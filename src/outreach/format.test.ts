import { describe, expect, it } from 'vitest';
import { formatRelativeTime } from './format';

const now = new Date('2026-06-09T12:00:00.000Z');

describe('formatRelativeTime', () => {
  it('shows "just now" under a minute', () => {
    expect(formatRelativeTime('2026-06-09T11:59:30.000Z', now)).toBe('just now');
  });
  it('shows minutes', () => {
    expect(formatRelativeTime('2026-06-09T11:45:00.000Z', now)).toBe('15m ago');
  });
  it('shows hours', () => {
    expect(formatRelativeTime('2026-06-09T09:00:00.000Z', now)).toBe('3h ago');
  });
  it('shows days', () => {
    expect(formatRelativeTime('2026-06-06T12:00:00.000Z', now)).toBe('3d ago');
  });
});
