// Plain TS. Finds every number in the guest's sentence. Code owns the values; Jev only says what
// each one means (see NUMBER_MEANINGS).

export type NumberMention = {
  /** Stable question id, e.g. "num_0". */
  id: string;
  value: number;
  /** The words around the number, so Jev can read it in context. */
  mention: string;
  /** The number exactly as written ("$300", "1.5k", "two"). */
  raw: string;
};

const WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};

const NUMBER = new RegExp(`\\$?\\s?\\d+(?:[.,]\\d+)?\\s?k\\b|\\$?\\s?\\d[\\d,]*(?:\\.\\d+)?|\\b(?:${Object.keys(WORDS).join("|")})\\b`, "gi");

function toValue(raw: string): number | undefined {
  const lower = raw.toLowerCase().replace(/[$\s]/g, "");
  if (lower in WORDS) return WORDS[lower];
  const k = lower.endsWith("k");
  const n = Number((k ? lower.slice(0, -1) : lower).replace(/,(?=\d{3}\b)/g, "").replace(",", "."));
  if (!Number.isFinite(n)) return undefined;
  return Math.round(k ? n * 1000 : n);
}

/** Up to 6 numbers, each with up to 4 words on either side. */
export function findNumbers(sentence: string): NumberMention[] {
  const out: NumberMention[] = [];
  for (const m of sentence.matchAll(NUMBER)) {
    const raw = m[0].trim();
    const value = toValue(raw);
    if (value === undefined) continue;
    const start = m.index ?? 0;
    const before = sentence.slice(0, start).split(/\s+/).filter(Boolean).slice(-4).join(" ");
    const after = sentence.slice(start + m[0].length).split(/\s+/).filter(Boolean).slice(0, 4).join(" ");
    out.push({ id: `num_${out.length}`, value, raw, mention: [before, raw, after].filter(Boolean).join(" ") });
    if (out.length === 6) break;
  }
  return out;
}
