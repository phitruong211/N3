// One example sentence holding a word just learned, to read at the end of a session.
import type { GrammarExample, SRSCard } from '../types/index.ts';
import type { DeckKind } from './deckCatalog.ts';

export type Pools = {
  vocabulary: { id: string; tu: string; examples?: GrammarExample[] }[];
  kanji: { id: string; kanji: string; examples?: GrammarExample[] }[];
  grammar: { id: string; pattern: string; examples?: GrammarExample[] }[];
};
export type Sentence = { sentence: string; reading: string; meaning: string; mark: [start: number, length: number]; word: string };

const JAPANESE = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々、]+$/u;

/** The forms of a front that can be looked for as written. A grammar pattern with slots or gaps gives none. */
function forms(front: string, kind: DeckKind): string[] {
  return front.replace(/[（(][^（()）]*[）)]/g, '').split(/[/／・]/)
    .map(part => part.trim().replace(/^[〜～…\s]+|[〜～…\s]+$/g, ''))
    .filter(part => JAPANESE.test(part) && (Array.from(part).length > 1 || (kind !== 'grammar' && /\p{Script=Han}/u.test(part))));
}

/** Where the word stands on its own: a single kanji inside a compound, or katakana inside a longer loanword, is another word. */
function find(sentence: string, word: string, kind: DeckKind): number {
  const same = kind === 'vocabulary' && /^\p{Script=Han}$/u.test(word) ? /\p{Script=Han}/u
    : /^[\p{Script=Katakana}ー]+$/u.test(word) ? /[\p{Script=Katakana}ー]/u : null;
  for (let at = sentence.indexOf(word); at >= 0; at = sentence.indexOf(word, at + 1)) {
    if (!same || (!same.test(sentence[at - 1] ?? '') && !same.test(sentence[at + word.length] ?? ''))) return at;
  }
  return -1;
}

export function readSentence(answered: readonly { id: string; kind: DeckKind }[], pools: Pools, srsCards: readonly SRSCard[]): Sentence | null {
  const items = new Map<string, { front: string; examples?: GrammarExample[] }>([
    ...pools.vocabulary.map(item => [`vocabulary:${item.id}`, { front: item.tu, examples: item.examples }] as const),
    ...pools.kanji.map(item => [`kanji:${item.id}`, { front: item.kanji, examples: item.examples }] as const),
    ...pools.grammar.map(item => [`grammar:${item.id}`, { front: item.pattern, examples: item.examples }] as const),
  ]);
  const studied = new Set(srsCards.filter(card => card.state !== 'new').flatMap(card => {
    const item = items.get(`${card.deckType}:${card.cardId}`);
    // Lone kana would match inside almost anything.
    return item ? forms(item.front, card.deckType).filter(form => form.length > 1 || /\p{Script=Han}/u.test(form)) : [];
  }));

  let best: Sentence | null = null, bestScore = -1;
  for (const { id, kind } of answered) {
    const item = items.get(`${kind}:${id}`);
    for (const word of item ? forms(item.front, kind) : []) {
      for (const example of item!.examples ?? []) {
        const sentence = example.japanese?.trim() ?? '', meaning = example.meaning?.trim();
        const length = Array.from(sentence).length;
        if (!meaning || length < 6 || length > 32 || sentence.replace(/[。．！？]+$/, '') === word) continue;
        const at = find(sentence, word, kind);
        if (at < 0) continue;
        const score = [...studied].filter(other => !word.includes(other) && !other.includes(word) && sentence.includes(other)).length;
        if (score > bestScore || (score === bestScore && sentence.length < best!.sentence.length)) {
          bestScore = score;
          best = { sentence, reading: example.reading?.trim() ?? '', meaning, mark: [at, word.length], word };
        }
      }
    }
  }
  return best;
}
