export type SentenceCharacter = {
  text: string;
  letter: string | null;
  position: number | null;
};

export type Sentence = {
  text: string;
  words: SentenceCharacter[][];
  letters: string[];
  offsets: number[];
};

export function parseSentence(value: string): Sentence | null {
  const text = value.normalize("NFC").trim().replace(/\s+/gu, " ");
  const letters: string[] = [];
  const offsets: number[] = [];
  let offset = 0;
  let unsupported = false;

  const words = text.split(" ").map((word) => {
    const characters = Array.from(word, (character): SentenceCharacter => {
      const upper = character.toUpperCase();
      const base = upper.normalize("NFD").replace(/\p{Mark}/gu, "");
      if (/^[A-Z]$/.test(base)) {
        const position = letters.length;
        letters.push(base);
        offsets.push(offset);
        offset += character.length;
        return { text: upper, letter: base, position };
      }
      unsupported ||= /\p{Letter}/u.test(character);
      offset += character.length;
      return { text: character, letter: null, position: null };
    });
    offset += 1;
    return characters;
  });

  return letters.length && !unsupported ? { text, words, letters, offsets } : null;
}
