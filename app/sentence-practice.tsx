"use client";

import { useState } from "react";
import { useLocale } from "./localization";
import type { Locale } from "./messages";
import type { Sentence } from "./sentences";

export function SentenceSequence({ sentence, position, prompt = sentence.text, lang, complete = false, showStatus = true }: {
  sentence: Sentence;
  position: number;
  prompt?: string;
  lang?: Locale;
  complete?: boolean;
  showStatus?: boolean;
}) {
  const { t } = useLocale();
  const finished = position === sentence.letters.length;

  return (
    <section className="sentence-sequence" id="propozitii" aria-labelledby="sentence-prompt">
      <h1 lang={lang} id="sentence-prompt" aria-live="polite">{prompt}</h1>
      <SentenceSlots key={sentence.text} sentence={sentence} position={position} />
      {showStatus && (complete || finished) && <p className="sentence-sequence-status" role="status">
        {complete ? t("practice.allComplete") : t("practice.sentenceComplete")}
      </p>}
    </section>
  );
}

function SentenceSlots({ sentence, position }: { sentence: Sentence; position: number }) {
  const [initialPosition] = useState(position);

  return (
    <div className="sentence-slots" aria-hidden="true">
      {sentence.words.map((word, wordIndex) => (
        <span className="sentence-word" key={wordIndex}>
          {word.map(({ text, position: index }, characterIndex) => index === null
            ? <span className="sentence-slot-punctuation" key={characterIndex}>{text}</span>
            : <span className="sentence-slot" data-current={index === position || undefined} key={characterIndex}>
                {index < position && <span className="sentence-slot-letter" data-arrival={index >= initialPosition || undefined}>{text}</span>}
              </span>)}
        </span>
      ))}
    </div>
  );
}
