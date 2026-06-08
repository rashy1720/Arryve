export type RawMessageInput = {
  fromEmail: string;
  fromName?: string | null;
  toEmail: string;
  subject: string;
  html: string;
  inReplyTo?: string | null; // RFC Message-ID of the message being replied to
  references?: string | null;
};

export function encodeHeaderWord(value: string): string {
  if (/^[\x00-\x7F]*$/.test(value)) return value;
  return `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;
}

export function buildRawMessage(input: RawMessageInput): string {
  const from = input.fromName
    ? `${encodeHeaderWord(input.fromName)} <${input.fromEmail}>`
    : input.fromEmail;

  const headers = [
    `From: ${from}`,
    `To: ${input.toEmail}`,
    `Subject: ${encodeHeaderWord(input.subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
  ];
  if (input.inReplyTo) {
    headers.push(`In-Reply-To: ${input.inReplyTo}`);
    headers.push(`References: ${input.references ?? input.inReplyTo}`);
  }

  const body = Buffer.from(input.html, 'utf8').toString('base64');
  const message = `${headers.join('\r\n')}\r\n\r\n${body}`;
  return Buffer.from(message, 'utf8').toString('base64url');
}
