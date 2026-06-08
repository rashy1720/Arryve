import { describe, expect, it } from 'vitest';
import {
  extractHeader,
  parseAddress,
  decodeBase64Url,
  parseGmailMessage,
  type GmailMessagePayload,
} from './gmailParse';

const headers = [
  { name: 'Subject', value: 'Hello there' },
  { name: 'From', value: 'Jane Doe <jane@grandhotel.com>' },
  { name: 'To', value: 'contact@tryarryve.com' },
  { name: 'Date', value: 'Wed, 03 Jun 2026 10:00:00 -0400' },
];

describe('extractHeader', () => {
  it('is case-insensitive and returns empty string when missing', () => {
    expect(extractHeader(headers, 'subject')).toBe('Hello there');
    expect(extractHeader(headers, 'FROM')).toBe('Jane Doe <jane@grandhotel.com>');
    expect(extractHeader(headers, 'Reply-To')).toBe('');
  });
});

describe('parseAddress', () => {
  it('extracts the bare address from a display-name header', () => {
    expect(parseAddress('Jane Doe <jane@grandhotel.com>')).toBe('jane@grandhotel.com');
  });
  it('passes through a bare address and lowercases it', () => {
    expect(parseAddress('Jane@Grandhotel.com')).toBe('jane@grandhotel.com');
  });
  it('returns empty string for junk', () => {
    expect(parseAddress('not an address')).toBe('');
  });
});

describe('decodeBase64Url', () => {
  it('decodes Gmail url-safe base64', () => {
    const data = Buffer.from('<p>Hi</p>', 'utf8').toString('base64url');
    expect(decodeBase64Url(data)).toBe('<p>Hi</p>');
  });
});

describe('parseGmailMessage', () => {
  const payload: GmailMessagePayload = {
    id: 'm1',
    threadId: 't1',
    internalDate: '1717420800000',
    payload: {
      mimeType: 'multipart/alternative',
      headers,
      parts: [
        { mimeType: 'text/plain', body: { data: Buffer.from('Hi there', 'utf8').toString('base64url') } },
        { mimeType: 'text/html', body: { data: Buffer.from('<p>Hi there</p>', 'utf8').toString('base64url') } },
      ],
    },
  };

  it('normalises an inbound message relative to the syncing mailbox', () => {
    const m = parseGmailMessage(payload, 'contact@tryarryve.com');
    expect(m.gmailMessageId).toBe('m1');
    expect(m.gmailThreadId).toBe('t1');
    expect(m.subject).toBe('Hello there');
    expect(m.fromEmail).toBe('jane@grandhotel.com');
    expect(m.toEmail).toBe('contact@tryarryve.com');
    expect(m.bodyText).toBe('Hi there');
    expect(m.bodyHtml).toBe('<p>Hi there</p>');
    expect(m.direction).toBe('INBOUND');
    expect(m.receivedAt?.getTime()).toBe(1717420800000);
    expect(m.sentAt).toBeNull();
  });

  it('marks a message from the mailbox itself as OUTBOUND', () => {
    const m = parseGmailMessage(payload, 'jane@grandhotel.com');
    expect(m.direction).toBe('OUTBOUND');
    expect(m.sentAt?.getTime()).toBe(1717420800000);
    expect(m.receivedAt).toBeNull();
  });

  it('falls back to single-part body and synthesises text from html', () => {
    const single: GmailMessagePayload = {
      id: 'm2',
      threadId: 't2',
      internalDate: '0',
      payload: {
        mimeType: 'text/html',
        headers,
        body: { data: Buffer.from('<p>Only HTML</p>', 'utf8').toString('base64url') },
      },
    };
    const m = parseGmailMessage(single, 'contact@tryarryve.com');
    expect(m.bodyHtml).toBe('<p>Only HTML</p>');
    expect(m.bodyText).toBe('Only HTML');
  });
});
