import { describe, expect, it } from 'vitest';
import { buildRawMessage, encodeHeaderWord } from './mime';

function decode(raw: string): string {
  return Buffer.from(raw, 'base64url').toString('utf8');
}

describe('encodeHeaderWord', () => {
  it('passes ASCII through unchanged', () => {
    expect(encodeHeaderWord('Hello there')).toBe('Hello there');
  });
  it('RFC 2047-encodes non-ASCII', () => {
    expect(encodeHeaderWord('Café')).toBe(`=?UTF-8?B?${Buffer.from('Café', 'utf8').toString('base64')}?=`);
  });
});

describe('buildRawMessage', () => {
  it('produces a base64url message with headers and a base64 html body', () => {
    const raw = buildRawMessage({
      fromEmail: 'contact@tryarryve.com',
      toEmail: 'jane@grandhotel.com',
      subject: 'Hello',
      html: '<p>Hi</p>',
    });
    const decoded = decode(raw);
    expect(decoded).toContain('From: contact@tryarryve.com');
    expect(decoded).toContain('To: jane@grandhotel.com');
    expect(decoded).toContain('Subject: Hello');
    expect(decoded).toContain('Content-Type: text/html; charset="UTF-8"');
    expect(decoded).toContain(Buffer.from('<p>Hi</p>', 'utf8').toString('base64'));
  });

  it('includes a display name and threading headers on replies', () => {
    const raw = buildRawMessage({
      fromEmail: 'contact@tryarryve.com',
      fromName: 'Arryve Team',
      toEmail: 'jane@grandhotel.com',
      subject: 'Re: Hello',
      html: '<p>Reply</p>',
      inReplyTo: '<abc@mail.gmail.com>',
    });
    const decoded = decode(raw);
    expect(decoded).toContain('From: Arryve Team <contact@tryarryve.com>');
    expect(decoded).toContain('In-Reply-To: <abc@mail.gmail.com>');
    expect(decoded).toContain('References: <abc@mail.gmail.com>');
  });
});
