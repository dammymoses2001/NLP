/**
 * Lightweight fuzzy keyword matching for typo-tolerant routing.
 * Keeps matching strict enough to avoid accidental intent switches.
 */

function normalizeWord(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function wordsFrom(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .map(normalizeWord)
    .filter((w) => w.length >= 3);
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array<number>(b.length + 1);

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost,
      );
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }

  return prev[b.length];
}

function maxDistanceFor(word: string): number {
  if (word.length <= 4) return 1;
  if (word.length <= 7) return 2;
  return 3;
}

export function isCloseWord(input: string, target: string): boolean {
  const a = normalizeWord(input);
  const b = normalizeWord(target);
  if (!a || !b) return false;
  if (a === b) return true;
  const threshold = Math.min(maxDistanceFor(a), maxDistanceFor(b));
  return levenshtein(a, b) <= threshold;
}

export function containsApproxKeyword(
  text: string,
  keywords: readonly string[],
): boolean {
  const words = wordsFrom(text);
  if (!words.length) return false;

  return keywords.some((keyword) => {
    const key = normalizeWord(keyword);
    if (!key) return false;
    return words.some((word) => isCloseWord(word, key));
  });
}
