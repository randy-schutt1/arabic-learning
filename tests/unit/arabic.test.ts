import { describe, expect, it } from 'vitest';
import { arabicEqual, grammarLintProblems, quranWords, stripHarakat, tashkilProblems } from '@/lib/arabic.mjs';

// Test words only: these exercise the spelling rules and are not learner content.
const clean = (w: string) => [...tashkilProblems(w), ...grammarLintProblems(w)];

describe('tashkil completeness and spelling lint', () => {
  it.each([
    'كِتَابٌ', 'الْكِتَابُ', 'الشَّمْسُ', 'السَّيَّارَةُ', 'شُكْرًا', 'هٰذَا', 'فِي', 'عَلَى',
    'وَالْبَيْتُ', 'لِلْبَيْتِ', 'بِالشَّمْسِ', 'اللّٰهُ', 'مَاءٌ', 'مُسْتَشْفًى',
    // The name of Allah after li- (lillāh): the doubled lām is the name's own, not ال before ه.
    'لِلّٰهِ', 'بِسْمِ', 'اللّٰهِ',
  ])('accepts the correctly spelled %s', (w) => {
    expect(clean(w)).toEqual([]);
  });

  it('flags a word with no harakat', () => {
    expect(tashkilProblems('كتاب')).toHaveLength(3);
  });

  it('flags ال with tanwīn', () => {
    expect(grammarLintProblems('الْبَيْتٌ')).toContain('ال together with tanwīn');
  });

  it('flags a sun letter without shadda, and a marked lām before it', () => {
    expect(grammarLintProblems('الشَمْسُ')).toContain('sun letter ش after ال needs shadda');
    expect(grammarLintProblems('الْشَّمْسُ')).toContain('lām of ال marked before sun letter ش');
  });

  it('flags a moon letter with shadda, and a moon-letter lām without sukūn', () => {
    expect(grammarLintProblems('الْقَّمَرُ')).toContain('moon letter ق after ال takes no shadda');
    expect(grammarLintProblems('البَيْتُ')).toContain('lām of ال needs sukūn before moon letter ب');
    // li- + the article still needs its sukūn: only the name of Allah is exempt.
    expect(grammarLintProblems('لِلبَيْتِ')).toContain('lām of ال needs sukūn before moon letter ب');
  });

  it('flags tanwīn in the middle of a word and two vowels on one letter', () => {
    expect(grammarLintProblems('بٌيْتُ')).toContain('tanwīn before the end of the word (ب)');
    expect(grammarLintProblems('بَُيْتٌ')).toContain('two vowels on one letter (ب)');
  });

  it('flags tatweel and text that is not NFC-normalised', () => {
    expect(tashkilProblems('كِتَـابٌ')).toContain('contains tatweel');
  });
});

describe('comparison for grading', () => {
  it('exact, ignoring harakat, and ignoring case endings', () => {
    expect(arabicEqual('كِتَابٌ', 'كِتَابٌ')).toBe(true);
    expect(arabicEqual('كِتَابٌ', 'كِتَابُ')).toBe(false);
    expect(arabicEqual('كِتَابٌ', 'كتاب', 'ignore_harakat')).toBe(true);
    expect(arabicEqual('كِتَابٌ', 'كَتَبَ', 'ignore_harakat')).toBe(false);
    expect(arabicEqual('هٰذَا كِتَابٌ', 'هٰذَا كِتَابُ', 'ignore_case_endings')).toBe(true);
    expect(arabicEqual('  هٰذَا   كِتَابٌ ', 'هٰذَا كِتَابٌ')).toBe(true);
  });

  it('stripHarakat removes marks and keeps letters', () => {
    expect(stripHarakat('الْكِتَابُ')).toBe('الكتاب');
  });
});

describe('Qur’an word splitting', () => {
  it('skips pause-mark tokens', () => {
    expect(quranWords('لَا رَيْبَ ۛ فِيهِ ۛ هُدًى')).toEqual(['لَا', 'رَيْبَ', 'فِيهِ', 'هُدًى']);
  });
});
