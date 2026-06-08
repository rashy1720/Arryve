// Standard 1x1 fully-transparent GIF (43 bytes).
const TRANSPARENT_GIF_BASE64 = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

export type RewrittenLink = { token: string; originalUrl: string };
export type PreparedHtml = { html: string; links: RewrittenLink[] };

export function transparentGif(): Buffer {
  return Buffer.from(TRANSPARENT_GIF_BASE64, 'base64');
}

// Rewrite absolute http(s) hrefs to tracked click URLs; leave mailto:/relative alone.
export function rewriteLinks(html: string, baseUrl: string, makeToken: () => string): PreparedHtml {
  const links: RewrittenLink[] = [];
  const rewritten = html.replace(/href="(https?:\/\/[^"]+)"/g, (_match, url: string) => {
    const token = makeToken();
    links.push({ token, originalUrl: url });
    return `href="${baseUrl}/api/outreach/track/click/${token}"`;
  });
  return { html: rewritten, links };
}

export function injectOpenPixel(html: string, baseUrl: string, openToken: string): string {
  const pixel = `<img src="${baseUrl}/api/outreach/track/open/${openToken}" width="1" height="1" alt="" style="display:none" />`;
  if (/<\/body>/i.test(html)) return html.replace(/<\/body>/i, `${pixel}</body>`);
  return html + pixel;
}

export function appendFooter(
  html: string,
  baseUrl: string,
  unsubToken: string,
  mailingAddress: string,
): string {
  const footer =
    `<div style="margin-top:24px;font-size:12px;color:#888">` +
    `<a href="${baseUrl}/api/outreach/unsubscribe/${unsubToken}">Unsubscribe</a>` +
    ` &middot; ${mailingAddress}</div>`;
  if (/<\/body>/i.test(html)) return html.replace(/<\/body>/i, `${footer}</body>`);
  return html + footer;
}

export type PrepareInput = {
  html: string;
  baseUrl: string;
  openToken: string;
  unsubToken: string;
  mailingAddress: string;
  makeLinkToken: () => string;
};

export function prepareOutboundHtml(input: PrepareInput): PreparedHtml {
  const rewritten = rewriteLinks(input.html, input.baseUrl, input.makeLinkToken);
  const withFooter = appendFooter(rewritten.html, input.baseUrl, input.unsubToken, input.mailingAddress);
  const withPixel = injectOpenPixel(withFooter, input.baseUrl, input.openToken);
  return { html: withPixel, links: rewritten.links };
}
