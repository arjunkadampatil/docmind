import { tokenize } from './text';

export const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Stemmed question terms (3+ letters) to mark inside a source chunk.
export const highlightTerms = (question: string) => [...new Set(tokenize(question))].filter((t) => t.length > 2);
