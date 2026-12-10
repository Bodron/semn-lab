import { parseSentence, type Sentence } from "./sentences";
import type { Locale } from "./messages";

function localize(pairs: readonly [string, string][]): Record<Locale, Sentence[]> {
  return {
    ro: pairs.map(([phrase]) => parseSentence(phrase)!),
    en: pairs.map(([, phrase]) => parseSentence(phrase)!),
  };
}

export const practiceSentences = localize([
  ["Ana are mere.", "Ana has apples."],
  ["Eu sunt Ana.", "I'm Ana."],
  ["Mă bucur să te văd.", "I'm glad to see you."],
  ["Jazzul îmi place.", "I like jazz."],
]);

export const quizSentences = localize([
  ["Lia bea ceai.", "Lia drinks tea."],
  ["Unde e cheia?", "Where is the key?"],
  ["Afară ninge.", "It's snowing outside."],
  ["Vlad cântă la pian.", "Vlad plays the piano."],
  ["Poți veni mâine?", "Can you come tomorrow?"],
  ["Am văzut un arici.", "I saw a hedgehog."],
  ["Sonia desenează o vulpe.", "Sonia is drawing a fox."],
  ["Mergem cu trenul la Brașov.", "We're taking the train to Brașov."],
  ["Pe lac plutesc trei rațe.", "Three ducks are swimming on the lake."],
  ["Joi, ne întâlnim la muzeu.", "We're meeting at the museum on Thursday."],
  ["Alex caută un caiet verde.", "Alex is looking for a green notebook."],
  ["Ce film alegem pentru seara asta?", "Which movie should we watch tonight?"],
]);
