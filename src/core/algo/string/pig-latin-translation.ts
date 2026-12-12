/**
 * pig-latin-translation.ts – Pig Latin Translation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Pig Latin is a playful word game with two rules. A word that begins with a
 * vowel keeps its letters and gains the suffix "way". A word that begins with
 * consonants moves the leading consonant cluster to the end and gains "ay".
 * The sentence is translated word by word, leaving the word order unchanged.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – each character is examined a constant number of times
 *   Space: O(n) for the translated sentence
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current word is YELLOW (comparing) while it is classified.
 *   - The transformed word is PINK (highlight) as it is produced.
 *   - Words already added to the result are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Only the first letter decides which rule applies.
 *   - The consonant cluster is moved, never reordered.
 *   - The 'y' is treated as a consonant, as in most classroom versions.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** Vowels for the first-letter test, in lower case. */
const VOWELS = "aeiou";

/**
 * Translate one word with the two Pig Latin rules.
 *
 * @param word The word to translate.
 * @returns The translated word.
 */
function translateWord(word: string): string {
    const lower = word.toLowerCase();
    if (lower.length > 0 && VOWELS.includes(lower.charAt(0))) {
        return `${word}way`;
    }
    let split = 0;
    while (split < word.length && !VOWELS.includes(lower.charAt(split))) {
        split += 1;
    }
    return `${word.slice(split)}${word.slice(0, split)}ay`;
}

/**
 * Build one row of character entities with a state per character.
 *
 * @param display The text to draw.
 * @param active Character range painted as the current word, or null.
 * @returns Character entities for the text layout.
 */
function makeView(display: string, active: [number, number] | null): VisualEntity[] {
    return makeCharacters(display).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (active && index >= active[0] && index < active[1]) {
            state = "comparing";
        }
        return { ...char, state };
    });
}

/**
 * The Pig Latin translator generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "algorithm visualization";
    const words = text.split(/\s+/).filter((word) => word.length > 0);

    let result = "";
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeView(text, null),
        edges: [],
        description: `Translating "${text}" into Pig Latin.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { words: words.length, translated: result },
    };
    step += 1;

    for (let w = 0; w < words.length; w += 1) {
        const word = words[w] ?? "";
        const lower = word.toLowerCase();
        const startsWithVowel = lower.length > 0 && VOWELS.includes(lower.charAt(0));

        yield {
            stepNumber: step,
            entities: makeView(`${word} -> ${result}`, [0, word.length]),
            edges: [],
            description: `Taking word ${w + 1} of ${words.length}: "${word}".`,
            codeLineNumber: 1,
            layout: "text",
            meta: { word: w + 1, current: word, translated: result },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeView(`${word} -> ${result}`, [0, word.length]),
            edges: [],
            description: startsWithVowel
                ? `"${word}" starts with a vowel.`
                : `"${word}" starts with a consonant.`,
            codeLineNumber: 2,
            layout: "text",
            meta: { word: w + 1, current: word, startsWithVowel, translated: result },
        };
        step += 1;

        const translated = translateWord(word);

        yield {
            stepNumber: step,
            entities: makeView(`${word} -> ${translated}`, [0, translated.length]),
            edges: [],
            description: startsWithVowel
                ? `Keep "${word}" and append "way".`
                : `Move the leading consonants and append "ay" to get "${translated}".`,
            codeLineNumber: startsWithVowel ? 3 : 4,
            layout: "text",
            meta: { word: w + 1, current: word, translated: result, transformed: translated },
        };
        step += 1;

        result = result.length === 0 ? translated : `${result} ${translated}`;

        yield {
            stepNumber: step,
            entities: makeView(`${word} -> ${translated}`, [0, translated.length]),
            edges: [],
            description: `Result so far: "${result}".`,
            codeLineNumber: 5,
            layout: "text",
            meta: { word: w + 1, current: word, translated: result },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeView(`${text} => ${result}`, null),
        edges: [],
        description: `Pig Latin of "${text}" is "${result}".`,
        codeLineNumber: 6,
        layout: "text",
        meta: { words: words.length, translated: result },
    };
}

/** The Pig Latin module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Each word follows one of two rules. If the first letter is a vowel, the word simply gains a 'way' suffix. Otherwise the opening consonant cluster is carried to the end and 'ay' is appended, which keeps the word recognizable while hiding its start.",
        invariants: [
            "Every word keeps all of its original letters, in their original order.",
            "Only the leading consonant cluster moves, and only for words that start with a consonant.",
            "The word order of the sentence never changes.",
        ],
        correctness:
            "A word that starts with a vowel is left intact and suffixed with 'way'. For any other word, the loop advances split over exactly the leading consonants, so word.slice(split) begins at the first vowel and word.slice(0, split) is exactly the cluster that was moved. Concatenating them with 'ay' therefore preserves the letters and applies the rule. Processing words independently reproduces the sentence translation.",
        complexityRationale:
            "For a word of length L the loop examines at most L characters and the slicing copies L characters, so the work is linear in the word length. Summed over the sentence this is linear in the total input length, and the output is the same size up to the added suffixes.",
        uses: [
            "Introductory string manipulation exercises",
            "Demonstrating slicing and concatenation",
            "Word games and language puzzles",
        ],
        references: [
            "Brewer, The Dictionary of Phrase and Fable (Pig Latin entry)",
            "Crystal, Language Play, University of Chicago Press",
        ],
        workedExample:
            "For 'algorithm visualization', 'algorithm' starts with a vowel and becomes 'algorithmway'. 'visualization' starts with the consonant 'v', so the v moves to the end and the word becomes 'isualizationvay'. The sentence is 'algorithmway isualizationvay'.",
    },
    id: "pig-latin-translation",
    name: "Pig Latin Translation",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    // One vowel-initial word and one consonant-initial word.
    defaultInput: { text: "algorithm visualization" },
    visualType: "text",
    run,
    pseudocode: [
        "start with the sentence and an empty result",
        "take the next word",
        "check whether the word starts with a vowel",
        'if it does, keep the word and append "way"',
        'otherwise move the leading consonants to the end and append "ay"',
        "add the transformed word to the result",
        "done: return the translated sentence",
    ],
};

export default module;
