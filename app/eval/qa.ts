// 25 question/answer pairs over the three sample documents, written by Arjun Kadam for this repo.
// `evidence` is a short phrase from the source: a retrieved chunk that contains it holds the answer.
export interface QA { id: number; doc: string; question: string; answer: string; evidence: string }

export const QA_PAIRS: QA[] = [
  { id: 1, doc: 'sample-candle', question: 'How are the candles called dips made?', answer: 'Lengths of cotton are hung by a loop, dipped into melted tallow, cooled and re-dipped until tallow builds up round the cotton.', evidence: 'dipped into melted tallow' },
  { id: 2, doc: 'sample-candle', question: 'Which old candle had been sunk in the sea for many years and still burned?', answer: 'A candle taken out of the Royal George, said to be by Colonel Pasley.', evidence: 'Royal George' },
  { id: 3, doc: 'sample-candle', question: 'How is tallow turned into stearic acid for stearin candles?', answer: 'The tallow is boiled with quick-lime into a soap, the soap is decomposed by sulphuric acid, leaving stearic acid and glycerin; the oil is then pressed out.', evidence: 'boiled with quick-lime' },
  { id: 4, doc: 'sample-candle', question: 'Can a wax candle be made by casting it in a mould?', answer: 'No. A wax candle can never be cast; wax is poured over hung cottons in coats and then rolled.', evidence: 'A wax candle can never be cast' },
  { id: 5, doc: 'sample-candle', question: 'Why does Faraday say the fluted, decorated candles are bad candles?', answer: 'Because of their external shape: they cannot form a regular cup, so they gutter.', evidence: 'they are bad because of their external shape' },
  { id: 6, doc: 'sample-candle', question: 'Why does a burning candle form a cup at the top?', answer: 'The ascending current of air caused by the flame\'s heat cools the outside edge, so the edge stays solid while the inside melts.', evidence: 'keep the edge much cooler than the part within' },
  { id: 7, doc: 'sample-candle', question: 'How does the melted fuel get up the wick to the flame?', answer: 'By capillary attraction, the same action that makes a towel wet.', evidence: 'capillary attraction that the fuel is conveyed' },
  { id: 8, doc: 'sample-candle', question: 'Why does the flame not burn all the way down the side of the wick?', answer: 'Because the melted tallow extinguishes the flame; an upside-down candle goes out for the same reason.', evidence: 'the melted tallow extinguishes the flame' },
  { id: 9, doc: 'sample-candle', question: 'What surprising thing does the shadow of a candle flame show?', answer: 'The part that looks darkest in the shadow is really the brightest part of the flame; the shadow also shows the ascending current of hot air.', evidence: 'the darkest part of the flame is, in reality, the brightest part' },
  { id: 10, doc: 'sample-candle', question: 'In the game of snapdragon, what makes the flame break into tongues?', answer: 'Air creeping in irregularly over the edge of the dish, so the flame cannot flow in one uniform stream.', evidence: 'the air creeping in over the edge of the dish' },
  { id: 11, doc: 'sample-photosynthesis', question: 'Where does photosynthesis take place in plant and algae cells?', answer: 'In organelles called chloroplasts.', evidence: 'organelles called chloroplasts' },
  { id: 12, doc: 'sample-photosynthesis', question: 'Why are most plants green?', answer: 'Chlorophyll does not absorb the green part of the light spectrum; it is reflected.', evidence: 'the reason that most plants have a green color' },
  { id: 13, doc: 'sample-photosynthesis', question: 'Which enzyme captures carbon dioxide in the Calvin cycle?', answer: 'RuBisCO.', evidence: 'the enzyme RuBisCO captures CO2 from the atmosphere' },
  { id: 14, doc: 'sample-photosynthesis', question: 'How efficiently do plants usually convert light into chemical energy?', answer: 'About 3 to 6 percent.', evidence: 'photosynthetic efficiency of 3–6%' },
  { id: 15, doc: 'sample-photosynthesis', question: 'When do CAM plants such as cacti fix carbon dioxide?', answer: 'At night, when their stomata are open.', evidence: 'fix the CO2 at night' },
  { id: 16, doc: 'sample-photosynthesis', question: 'How old are the oldest fossils thought to be of photosynthetic organisms?', answer: 'About 3.4 billion years old.', evidence: 'dated at 3.4 billion years old' },
  { id: 17, doc: 'sample-photosynthesis', question: 'Who showed with isotopes that the oxygen released in photosynthesis comes from water?', answer: 'Samuel Ruben and Martin Kamen.', evidence: 'Samuel Ruben and Martin Kamen' },
  { id: 18, doc: 'sample-photosynthesis', question: 'Who proposed the term photosynthesis, and when?', answer: 'The American botanist Charles Reid Barnes, in 1893.', evidence: 'Charles Reid Barnes' },
  { id: 19, doc: 'sample-photosynthesis', question: 'What are the four main factors that influence photosynthesis?', answer: 'Light irradiance and wavelength, water absorption, carbon dioxide concentration, and temperature.', evidence: 'four main factors influencing photosynthesis' },
  { id: 20, doc: 'sample-photosynthesis', question: 'Why is the RuBisCO salvage pathway called photorespiration?', answer: 'Because it consumes oxygen in a light-dependent way and releases carbon dioxide.', evidence: 'light-dependent oxygen consumption and the release of carbon dioxide' },
  { id: 21, doc: 'sample-readme', question: 'Which embedding model does DocMind use and how large are its vectors?', answer: 'all-MiniLM-L6-v2, 8-bit quantized, with 384-dimensional vectors, run with transformers.js in a Web Worker.', evidence: '384 dimensions, 8-bit quantized' },
  { id: 22, doc: 'sample-readme', question: 'What does DocMind send to the server when I ask a question?', answer: 'Only the six most relevant passages, the question and the last few chat turns; documents themselves stay in the browser.', evidence: 'six most relevant passages' },
  { id: 23, doc: 'sample-readme', question: 'How are the BM25 and vector results combined?', answer: 'With Reciprocal Rank Fusion (k = 60), then optionally MMR re-ranking for diversity.', evidence: 'Reciprocal Rank Fusion (k = 60)' },
  { id: 24, doc: 'sample-readme', question: 'How many chat requests can one IP make?', answer: '15 requests per 10 minutes.', evidence: '15 requests per 10 minutes' },
  { id: 25, doc: 'sample-readme', question: 'What is the largest file I can upload?', answer: '15 MB per file.', evidence: 'up to 15 MB each' },
];

// Questions the samples cannot answer: the model should say it could not find the answer.
export const UNANSWERABLE = [
  'What is the boiling point of tungsten?',
  'Who won the 2018 FIFA World Cup?',
  'How much does a DocMind Pro subscription cost per month?',
];
