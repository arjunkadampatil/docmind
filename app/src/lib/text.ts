const STOP = new Set(
  `a about above after again against all am an and any are as at be because been before being below between both but by can
  could did do does doing down during each few for from further had has have having he her here hers him his how i if in into
  is it its itself just me more most my no nor not now of off on once only or other our out over own same she should so some
  such than that the their them then there these they this those through to too under until up very was we were what when
  where which while who whom why will with would you your yours`.split(/\s+/),
);

// Very light stemmer so "reactions"/"reaction" and "produces"/"produced" meet.
export function stem(w: string): string {
  if (w.length <= 4) return w;
  return w.replace(/ies$/, 'y').replace(/(ing|ed|es|s)$/, '');
}

export function tokenize(text: string): string[] {
  return (text.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]+/g) ?? [])
    .filter((w) => !STOP.has(w) && (w.length > 1 || /\d/.test(w)))
    .map(stem);
}

// Rough token count used for chunk sizes: about 4 characters per token for English text.
export const approxTokens = (s: string) => Math.ceil(s.length / 4);
