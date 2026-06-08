import { describe, expect, it } from 'vitest';
import { threadStatus, summarizeThreads, type ThreadMessageRow } from './threadView';

describe('threadStatus', () => {
  it('is replied when an inbound message exists', () => {
    expect(threadStatus(true, [])).toBe('replied');
  });
  it('is replied when a REPLY event exists', () => {
    expect(threadStatus(false, [{ type: 'REPLY' }])).toBe('replied');
  });
  it('is opened when only an OPEN event exists', () => {
    expect(threadStatus(false, [{ type: 'OPEN' }])).toBe('opened');
  });
  it('is no-reply otherwise', () => {
    expect(threadStatus(false, [{ type: 'DELIVERED' }])).toBe('no-reply');
  });
});

describe('summarizeThreads', () => {
  const rows: ThreadMessageRow[] = [
    {
      gmailThreadId: 't1',
      subject: 'Intro',
      fromEmail: 'contact@tryarryve.com',
      toEmail: 'jane@grandhotel.com',
      direction: 'OUTBOUND',
      activityAt: '2026-06-01T10:00:00.000Z',
      events: [{ type: 'OPEN' }],
    },
    {
      gmailThreadId: 't1',
      subject: 'Re: Intro',
      fromEmail: 'jane@grandhotel.com',
      toEmail: 'contact@tryarryve.com',
      direction: 'INBOUND',
      activityAt: '2026-06-02T09:00:00.000Z',
      events: [],
    },
  ];

  it('groups messages into one thread with rolled-up status and latest activity', () => {
    const out = summarizeThreads(rows);
    expect(out).toHaveLength(1);
    expect(out[0].gmailThreadId).toBe('t1');
    expect(out[0].messageCount).toBe(2);
    expect(out[0].status).toBe('replied');
    expect(out[0].lastActivityAt).toBe('2026-06-02T09:00:00.000Z');
    expect(out[0].subject).toBe('Re: Intro');
    expect(out[0].participants).toContain('jane@grandhotel.com');
  });

  it('sorts threads by most recent activity first', () => {
    const out = summarizeThreads([
      { ...rows[0], gmailThreadId: 'old', activityAt: '2026-05-01T00:00:00.000Z' },
      { ...rows[1], gmailThreadId: 'new', activityAt: '2026-06-09T00:00:00.000Z' },
    ]);
    expect(out.map((t) => t.gmailThreadId)).toEqual(['new', 'old']);
  });
});
