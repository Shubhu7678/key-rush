import type { Language } from '../lib/hindi';
import { easySentences } from './easySentences';
import { easyHindiSentences, hindiSentences } from './hindiSentences';
import { moreSentences } from './moreSentences';
import type { QuoteLength } from './practiceText';

const firstSentences: Record<QuoteLength, string[]> = {
  short: [
    'Small steps build steady habits.',
    'Clear focus makes practice easier.',
    'Take a breath and keep going.',
    'A calm hand finds every key.',
    'Good rhythm grows with practice.',
    'Bright ideas begin with focus.',
    'Each new try makes progress.',
    'The quiet morning feels fresh.',
    'The river runs under the old bridge.',
    'Fresh bread smells warm and sweet.',
    'We planted beans beside the fence.',
    'A kind word can change a day.',
    'The train arrived right on time.',
    'Rain tapped softly on the window.',
    'She painted the door bright blue.',
    'Our team solved the puzzle together.',
    'The cat slept on a sunny step.',
    'He packed a map and a water bottle.',
    'Stars filled the sky after dark.',
    'Good questions lead to better answers.',
    'The kettle began to sing.',
    'Wind carried leaves across the yard.',
    'They walked home along the shore.',
    'A short break can clear your head.',
    'The library opens early today.',
    'Green hills rolled toward the sea.',
    'My notebook is full of sketches.',
    'The baker waved from the doorway.',
    'Slow down when the words get hard.',
    'The lamp cast a soft yellow glow.',
    'Birds gathered on the power line.',
    'We found a shortcut through the park.',
  ],
  medium: [
    'A relaxed rhythm helps every sentence feel easier to type.',
    'Practice a little each day and your hands will remember the keys.',
    'The curious student found a comfortable pace and kept moving forward.',
    'Careful typing turns small improvements into lasting confidence.',
    'A clear sentence gives your fingers a path to follow.',
    'Stay patient when a tricky word asks for another try.',
    'Good posture and steady breathing make long sessions feel lighter.',
    'New ideas often appear when the room is quiet and bright.',
    'The market was busy with people choosing ripe fruit and fresh flowers.',
    'A gentle breeze moved through the trees while the children played outside.',
    'He fixed the squeaky gate with a drop of oil and a little patience.',
    'The museum guide told stories that made the old objects feel alive.',
    'She kept a small journal to record the birds that visited her garden.',
    'Our neighbors shared a basket of tomatoes from their summer harvest.',
    'The hikers paused at the ridge to watch clouds drift over the valley.',
    'A good recipe leaves room for you to taste and adjust as you cook.',
    'The night bus hummed along the empty road toward the sleeping town.',
    'They built a wooden shelf that fit perfectly beneath the window.',
    'Writing a plan on paper can make a large task feel much smaller.',
    'The orchestra tuned their strings before the lights began to fade.',
    'A lighthouse stood alone on the cliff and guided the boats home.',
    'The gardener watered the seedlings before the heat of the afternoon.',
    'We traded books and talked about our favorite chapters over tea.',
    'The mechanic listened to the engine and knew exactly what was wrong.',
    'Snow covered the rooftops and made the whole street strangely quiet.',
    'An honest answer is often more useful than a clever one.',
    'The puppy chased its own shadow until it was too tired to stand.',
    'Learning a new skill takes time, but each attempt teaches you something.',
    'The ferry crossed the harbor as the city lights flickered on.',
    'Fresh paint and open windows made the small room feel brand new.',
    'The farmer checked the sky and decided to cut the hay tomorrow.',
    'A shared meal can turn a group of strangers into friends.',
  ],
  long: [
    'A thoughtful typist takes time to find a steady rhythm, watches each word appear, and lets accuracy lead the way.',
    'The best practice session is one that feels focused but relaxed, with enough variety to keep your attention moving.',
    'When the keys begin to feel familiar, you can spend less time searching and more time shaping the thought you want to share.',
    'Every sentence is a small journey across the keyboard, and each careful repetition makes the next one feel more natural.',
    'A quiet moment, a clear idea, and patient hands can turn a long paragraph into a smooth stream of words.',
    'Try to notice the spaces between words as well as the letters, because a comfortable pace depends on both.',
    'Progress does not need to arrive all at once; it grows through many short sessions and a willingness to begin again.',
    'The more often you practice with intention, the more your hands learn to move without interrupting your thoughts.',
    'The old clockmaker worked by the window all morning, turning tiny screws with such care that the shop seemed to hold its breath.',
    'When the storm finally passed, the whole village came outside to clear the branches and check that every neighbor was safe.',
    'A long walk without a destination can untangle a problem that hours of staring at a desk could not begin to solve.',
    'The explorers followed the narrow stream for most of the day, hoping it would lead them to the lake drawn on their faded map.',
    'She had never baked a loaf before, yet the smell that filled the kitchen convinced everyone that she had done something right.',
    'Good teams are not the ones that never disagree, but the ones that listen closely and still move forward together.',
    'The first light of dawn spread across the fields while the farmers loaded their carts and started toward the market.',
    'If you keep your wrists relaxed and your eyes on the screen, your fingers will slowly learn where every letter lives.',
    'The bookshop on the corner stayed open late, offering warm chairs and quiet shelves to anyone who wanted to linger.',
    'He repaired the bicycle piece by piece, laying each part on a clean cloth so that nothing would be lost in the grass.',
    'From the top of the tower the streets looked like thin ribbons, and the busy crowds moved as slowly as drifting sand.',
    'It is easier to build a habit when the first step is so small that you cannot find a good reason to skip it.',
    'The violinist practiced the same difficult passage until the notes stopped sounding like work and started sounding like music.',
    'Every autumn the family gathered under the walnut tree to sort the harvest and retell the stories they already knew.',
    'The scientist wrote down every result, including the strange ones, because surprises often point toward something new.',
    'A calm voice and a simple explanation can help someone understand an idea that once seemed far beyond their reach.',
  ],
};

export const sentenceBank: Record<QuoteLength, string[]> = {
  short: [...firstSentences.short, ...moreSentences.short],
  medium: [...firstSentences.medium, ...moreSentences.medium],
  long: [...firstSentences.long, ...moreSentences.long],
};

const allSentences = Object.values(sentenceBank).flat();
// One deck holds both sets; which is dealt from follows from the difficulty.
const BANKS = {
  english: { easy: easySentences, full: sentenceBank },
  hindi: { easy: easyHindiSentences, full: hindiSentences },
};
const deckSentences = (language: Language) => [...Object.values(BANKS[language].full).flat(), ...Object.values(BANKS[language].easy).flat()];

// Roughly the text visible ahead of the cursor, so sentences already on screen are not dealt again.
const LOOKAHEAD_CHARACTERS = 400;

const DECK_KEYS = { english: 'keyrush-sentence-deck', hindi: 'keyrush-sentence-deck-hindi' };

function shuffle(items: string[]) {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [items[index], items[swap]] = [items[swap], items[index]];
  }
  return items;
}

/**
 * The order sentences will be dealt in. It carries on from the last visit, so reloading the page
 * doesn't bring back text that was only just typed. Sentences added since then go in front.
 */
export function createSentenceDeck(language: Language = 'english') {
  const sentences = deckSentences(language);
  let saved: string[] = [];
  try {
    const stored = JSON.parse(localStorage.getItem(DECK_KEYS[language]) ?? '[]');
    if (Array.isArray(stored)) saved = stored;
  } catch {
    // Unreadable or blocked storage: deal from a fresh shuffle.
  }
  const known = new Set(sentences);
  const kept = [...new Set(saved)].filter((sentence) => known.has(sentence));
  const had = new Set(kept);
  return [...shuffle(sentences.filter((sentence) => !had.has(sentence))), ...kept];
}

export function saveSentenceDeck(deck: string[], language: Language = 'english') {
  try {
    localStorage.setItem(DECK_KEYS[language], JSON.stringify(deck));
  } catch {
    // Storage full or blocked: the order just won't outlast this visit.
  }
}

export function sentencesFor(deck: string[], length?: QuoteLength, easy = false, language: Language = 'english') {
  const bank = BANKS[language][easy ? 'easy' : 'full'];
  const wanted = new Set(length ? bank[length] : Object.values(bank).flat());
  return deck.filter((sentence) => wanted.has(sentence));
}

/** Moves every sentence the last run showed to the back of the deck. */
export function advanceDeck(deck: string[], typedCharacters: number, length?: QuoteLength, easy = false, language: Language = 'english') {
  const seen = new Set<string>();
  let characters = 0;
  for (const sentence of sentencesFor(deck, length, easy, language)) {
    if (characters >= typedCharacters + LOOKAHEAD_CHARACTERS) break;
    seen.add(sentence);
    characters += sentence.length + 1;
  }
  return [...deck.filter((sentence) => !seen.has(sentence)), ...deck.filter((sentence) => seen.has(sentence))];
}

export function getRandomSentence(length?: QuoteLength, exclude?: string) {
  const choices = (length ? sentenceBank[length] : allSentences).filter((sentence) => sentence !== exclude);
  const available = choices.length ? choices : length ? sentenceBank[length] : allSentences;
  return available[Math.floor(Math.random() * available.length)];
}
