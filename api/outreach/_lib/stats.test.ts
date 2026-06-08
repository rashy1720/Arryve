import { describe, it, expect } from 'vitest';
import { messageOutcome, summarizeFunnel } from './stats';

describe('messageOutcome', () => {
  it('ranks reply over click over open over delivered', () => {
    expect(messageOutcome([{ type: 'REPLY' }, { type: 'OPEN' }])).toBe('replied');
    expect(messageOutcome([{ type: 'CLICK' }, { type: 'OPEN' }])).toBe('clicked');
    expect(messageOutcome([{ type: 'OPEN' }])).toBe('opened');
    expect(messageOutcome([{ type: 'DELIVERED' }])).toBe('delivered');
    expect(messageOutcome([])).toBe('delivered');
  });
});

describe('summarizeFunnel', () => {
  it('returns zeroes for no messages', () => {
    expect(summarizeFunnel([])).toEqual({
      sent: 0, opened: 0, clicked: 0, replied: 0, openRate: 0, clickRate: 0, replyRate: 0,
    });
  });

  it('counts distinct engaged messages and computes integer-percent rates', () => {
    const funnel = summarizeFunnel([
      { events: [{ type: 'DELIVERED' }, { type: 'OPEN' }] },
      { events: [{ type: 'DELIVERED' }, { type: 'OPEN' }, { type: 'CLICK' }] },
      { events: [{ type: 'DELIVERED' }, { type: 'OPEN' }, { type: 'REPLY' }] },
      { events: [{ type: 'DELIVERED' }] },
    ]);
    expect(funnel).toEqual({
      sent: 4, opened: 3, clicked: 1, replied: 1, openRate: 75, clickRate: 25, replyRate: 25,
    });
  });
});
