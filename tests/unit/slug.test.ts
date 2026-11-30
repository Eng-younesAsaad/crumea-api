import { describe, expect, it } from 'vitest';
import { toSlug } from '../../src/lib/slug.js';

describe('toSlug', () => {
  it('strips Unicode diacritics and lowercases text', () => {
    expect(toSlug('CRUMÉA Brioche')).toBe('crumea-brioche');
    expect(toSlug('Tarte au Citron Meringuée')).toBe('tarte-au-citron-meringuee');
    expect(toSlug('Praliné Noisette & Crème Brûlée')).toBe('praline-noisette-creme-brulee');
  });

  it('collapses punctuation and consecutive whitespace into a single hyphen', () => {
    expect(toSlug('Tarts & Cakes / Viennoiserie')).toBe('tarts-cakes-viennoiserie');
    expect(toSlug('  Miche   de   Campagne --- Seigle & Noix  ')).toBe(
      'miche-de-campagne-seigle-noix',
    );
  });

  it('trims leading and trailing hyphens and returns empty string for non-alphanumeric input', () => {
    expect(toSlug('---Paris-Brest---')).toBe('paris-brest');
    expect(toSlug('***&&&')).toBe('');
  });
});
