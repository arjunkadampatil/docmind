import type { DocKind } from '../lib/parse';

export interface Sample { id: string; title: string; file: string; kind: Exclude<DocKind, 'url'>; credit: string; licence: string; link: string }

// Preloaded on first visit so the demo works without uploading anything. All three are openly licensed.
export const SAMPLES: Sample[] = [
  {
    id: 'sample-candle',
    title: 'The Chemical History of a Candle, Lecture I (Faraday, 1861)',
    file: '/samples/faraday-candle-lecture-1.pdf',
    kind: 'pdf',
    credit: 'Michael Faraday, 1861',
    licence: 'Public domain',
    link: 'https://www.gutenberg.org/ebooks/14474',
  },
  {
    id: 'sample-photosynthesis',
    title: 'Photosynthesis (Wikipedia)',
    file: '/samples/photosynthesis-wikipedia.md',
    kind: 'md',
    credit: 'Wikipedia contributors',
    licence: 'CC BY-SA 4.0',
    link: 'https://en.wikipedia.org/wiki/Photosynthesis',
  },
  {
    id: 'sample-readme',
    title: 'DocMind README',
    file: '/samples/docmind-readme.md',
    kind: 'md',
    credit: 'Arjun Kadam',
    licence: 'MIT',
    link: 'https://github.com/arjunkadampatil/docmind',
  },
];

export const SAMPLE_QUESTIONS = [
  'Why does a candle flame stay cup-shaped at the top of the candle?',
  'What is the Calvin cycle and where does it happen?',
  'How does DocMind keep my documents private?',
];
