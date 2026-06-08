import { describe, expect, it } from 'vitest';
import {
  rewriteLinks,
  injectOpenPixel,
  appendFooter,
  prepareOutboundHtml,
  transparentGif,
} from './tracking';

const BASE = 'https://outreach.tryarryve.com';

describe('rewriteLinks', () => {
  it('rewrites http(s) hrefs to tracked redirects and records the map', () => {
    let n = 0;
    const out = rewriteLinks(
      '<a href="https://grandhotel.com/book">Book</a> <a href="mailto:x@y.com">mail</a>',
      BASE,
      () => `tok${++n}`,
    );
    expect(out.html).toContain(`href="${BASE}/api/outreach/track/click/tok1"`);
    expect(out.html).toContain('href="mailto:x@y.com"'); // non-http left alone
    expect(out.links).toEqual([{ token: 'tok1', originalUrl: 'https://grandhotel.com/book' }]);
  });
});

describe('injectOpenPixel', () => {
  it('inserts the pixel before </body> when present', () => {
    const out = injectOpenPixel('<body><p>Hi</p></body>', BASE, 'OPEN');
    expect(out).toContain(`${BASE}/api/outreach/track/open/OPEN`);
    expect(out.indexOf('track/open/OPEN')).toBeLessThan(out.indexOf('</body>'));
  });
  it('appends the pixel when there is no body tag', () => {
    const out = injectOpenPixel('<p>Hi</p>', BASE, 'OPEN');
    expect(out.endsWith('/>')).toBe(true);
    expect(out).toContain('track/open/OPEN');
  });
});

describe('appendFooter', () => {
  it('adds an unsubscribe link and the mailing address', () => {
    const out = appendFooter('<p>Hi</p>', BASE, 'UNSUB', 'Arryve, Cincinnati, OH');
    expect(out).toContain(`${BASE}/api/outreach/unsubscribe/UNSUB`);
    expect(out).toContain('Arryve, Cincinnati, OH');
  });
});

describe('transparentGif', () => {
  it('returns a valid GIF89a image', () => {
    const gif = transparentGif();
    expect(gif).toBeInstanceOf(Buffer);
    expect(gif.subarray(0, 6).toString('ascii')).toBe('GIF89a');
    expect(gif[gif.length - 1]).toBe(0x3b); // GIF trailer byte
  });
});

describe('prepareOutboundHtml', () => {
  it('rewrites links, appends footer, and injects the pixel', () => {
    const out = prepareOutboundHtml({
      html: '<body><a href="https://x.com/a">a</a></body>',
      baseUrl: BASE,
      openToken: 'OPEN',
      unsubToken: 'UNSUB',
      mailingAddress: 'Arryve, Cincinnati, OH',
      makeLinkToken: () => 'L1',
    });
    expect(out.links).toEqual([{ token: 'L1', originalUrl: 'https://x.com/a' }]);
    expect(out.html).toContain('track/click/L1');
    expect(out.html).toContain('unsubscribe/UNSUB');
    expect(out.html).toContain('track/open/OPEN');
  });
});
