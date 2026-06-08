import { describe, it, expect } from 'vitest';
import { renderTemplate } from './personalize';

describe('renderTemplate', () => {
  it('substitutes known tokens', () => {
    expect(renderTemplate('Hi {{firstName}}!', { firstName: 'Jenni' })).toBe('Hi Jenni!');
  });

  it('replaces unknown or empty tokens with an empty string', () => {
    expect(renderTemplate('Hi {{firstName}} {{lastName}}', { firstName: 'Jenni' })).toBe('Hi Jenni ');
  });

  it('handles repeated tokens and surrounding whitespace in the tag', () => {
    expect(renderTemplate('{{ firstName }}/{{firstName}}', { firstName: 'A' })).toBe('A/A');
  });

  it('leaves text with no tokens untouched', () => {
    expect(renderTemplate('No tokens here', { firstName: 'X' })).toBe('No tokens here');
  });
});
