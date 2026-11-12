import { Fragment } from 'react';

// English text with Arabic in it (lesson titles such as "ن ي, kasra and ḍamma", or "Read and say
// بَ تَ ثَ"). Each Arabic run is set apart as its own right-to-left run in the Arabic font, a size
// up so its harakat stay readable, and isolated so neighbouring punctuation stays on its own side.

const ARABIC_RUN = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]+(?:[  ]+[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]+)*/g;

export function Mixed({ text }: { text: string }) {
  const parts: (string | { ar: string })[] = [];
  let last = 0;
  for (const m of text.matchAll(ARABIC_RUN)) {
    if (m.index! > last) parts.push(text.slice(last, m.index));
    parts.push({ ar: m[0] });
    last = m.index! + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return (
    <>
      {parts.map((p, i) =>
        typeof p === 'string' ? (
          <Fragment key={i}>{p}</Fragment>
        ) : (
          <span key={i} lang="ar" dir="rtl" className="ar-inline">
            {p.ar}
          </span>
        ),
      )}
    </>
  );
}
