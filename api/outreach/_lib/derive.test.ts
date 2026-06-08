import { describe, expect, it } from 'vitest';
import { domainOf, displayNameParts } from './derive';

describe('domainOf', () => {
  it('returns the lowercased domain', () => {
    expect(domainOf('Jane@GrandHotel.com')).toBe('grandhotel.com');
  });
  it('returns empty string for junk', () => {
    expect(domainOf('nope')).toBe('');
  });
});

describe('displayNameParts', () => {
  it('splits a quoted display name into first/last', () => {
    expect(displayNameParts('Jane Doe <jane@x.com>')).toEqual({ firstName: 'Jane', lastName: 'Doe' });
  });
  it('handles a single-token name', () => {
    expect(displayNameParts('Cher <cher@x.com>')).toEqual({ firstName: 'Cher', lastName: null });
  });
  it('returns nulls when only a bare address is present', () => {
    expect(displayNameParts('jane@x.com')).toEqual({ firstName: null, lastName: null });
  });
});
