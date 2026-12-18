// Inline citations look like [1], [2][3] or [1, 4]. Numbers refer to the 1-based position of a context chunk.
const CITE = /\[(\d+(?:\s*,\s*\d+)*)\]/g;

export function parseCitations(text: string, max = Infinity): number[] {
  const seen: number[] = [];
  for (const m of text.matchAll(CITE)) {
    for (const n of m[1].split(',').map((x) => Number(x.trim()))) if (n >= 1 && n <= max && !seen.includes(n)) seen.push(n);
  }
  return seen;
}

// Turns citations into Markdown links the chat renderer shows as buttons; numbers outside the context are left as text.
export function linkCitations(text: string, max: number): string {
  return text.replace(CITE, (whole, nums: string) => {
    const ns = nums.split(',').map((x) => Number(x.trim()));
    if (ns.some((n) => n < 1 || n > max)) return whole;
    return ns.map((n) => `[\\[${n}\\]](#cite-${n})`).join('');
  });
}
