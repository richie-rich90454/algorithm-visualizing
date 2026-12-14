/**
 * zimin-word-generation.ts - Zimin words (sesquipowers).
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Zimin words are built by doubling: Z1 is the letter a, and each next level
 * writes the previous word, a fresh letter, and the previous word again. The
 * sequence begins a, aba, abacaba, abacabadabacaba. Every word is a palindrome
 * of length 2^k - 1 that contains exactly k distinct letters.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n) - the output itself has 2^n - 1 characters
 *   Space: O(2^n) - the stored word
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Characters of the current word are drawn in order.
 *   - The copied half is BLUE (comparing); the inserted letter is YELLOW.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const LETTERS = "abcdefghijklmnopqrstuvwxyz";

/** Build the first `levels` Zimin words, with Z1 = "a". */
export function ziminWords(levels: number): string[] {
    const words = ["a"];
    for (let k = 2; k <= levels; k += 1) {
        const previous = words[words.length - 1] as string;
        words.push(previous + LETTERS.charAt((k - 1) % LETTERS.length) + previous);
    }
    return words;
}

function wordEntities(word: string, center: number): VisualEntity[] {
    return [...word].map((ch, index) => {
        let state: EntityState = "idle";
        if (index < center) state = "sorted";
        else if (index === center) state = "highlight";
        else state = "comparing";
        return {
            id: `char-${index}`,
            type: "character",
            label: ch,
            value: ch,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { levels?: number } | null) ?? {};
    const requested = typeof task.levels === "number" && Number.isFinite(task.levels) ? Math.floor(task.levels) : 5;
    const levels = Math.min(Math.max(requested, 1), 6);
    let word = "a";
    let step = 0;

    const frame = (description: string, line: number, center = -1): VisualFrame => ({
        stepNumber: step++,
        entities: wordEntities(word, center),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: {
            level: (word.length + 1).toString(2).length - 1,
            length: word.length,
            word,
            distinctLetters: new Set(word).size,
        },
    });

    yield frame("Start with Z1 = a.", 0, 0);
    for (let k = 2; k <= levels; k += 1) {
        yield frame(`Begin level ${k}; the previous word has length ${word.length}.`, 1);
        const letter = LETTERS.charAt((k - 1) % LETTERS.length);
        yield frame(`The next unused letter is ${letter}.`, 2);
        const center = word.length;
        word = word + letter + word;
        yield frame(`Form Z${k} = Z${k - 1} · ${letter} · Z${k - 1}.`, 3, center);
        yield frame(`Record Z${k}: length ${word.length} = 2^${k} - 1.`, 4, center);
    }
    yield frame(`Done: Z${levels} is ${word}.`, 5, Math.floor(word.length / 2));
}

const module: AlgorithmModule = {
    id: "zimin-word-generation",
    name: "Zimin Word Generation",
    category: "string",
    complexity: { time: "O(2^n)", space: "O(2^n)" },
    defaultInput: { levels: 5 },
    visualType: "text",
    run,
    pseudocode: [
        "set the first Zimin word Z1 to the single letter a",
        "for each level k from 2 to the requested number of levels",
        "take the next unused letter x",
        "form Zk by writing Z(k-1), then x, then Z(k-1) again",
        "record Zk and its length 2^k - 1",
        "done: return the last Zimin word",
    ],
    education: {
        intuition:
            "Doubling a word around a fresh letter creates a palindrome with a very rigid structure. Because the previous word appears twice, any pattern that fits in it appears at both ends, and the new letter separates the copies. Zimin used exactly this shape to show that a single word pattern can force arbitrarily long unavoidable repetitions.",
        invariants: [
            "Zk is a palindrome, because it is a copy of a palindrome, one letter, and the same palindrome reversed by symmetry.",
            "The length of Zk is 2^k - 1.",
            "Z(k-1) is both a prefix and a suffix of Zk.",
            "Zk contains exactly k distinct letters.",
        ],
        correctness:
            "The construction is literal: Zk := Z(k-1) x Z(k-1). By induction the previous word has length 2^(k-1) - 1, so the new length is 2 · (2^(k-1) - 1) + 1 = 2^k - 1. It is a palindrome because a palindrome wrapped around a single letter is again a palindrome. The letter x is new, so the distinct-letter count rises by one from k - 1 to k.",
        complexityRationale:
            "Level k produces 2^k - 1 characters, and the sum over all levels is dominated by the last one, so both time and space are O(2^n). No smarter bound is possible because the answer itself is exponentially long.",
        uses: [
            "Combinatorics on words and the study of unavoidable patterns",
            "Constructing long palindromes with bounded letter alphabet",
            "Teaching recursion, string doubling, and exponential growth",
            "Benchmarks for string data structures that must handle highly repetitive input",
        ],
        references: [
            "Zimin, Blocking Sets of Terms, Mat. Sb. 119 (1982)",
            "Lothaire, Algebraic Combinatorics on Words, Cambridge University Press (2002)",
            "Cooper and Rorabaugh, Bounds on Zimin Word Avoidance, Electronic Journal of Combinatorics (2013)",
        ],
        workedExample:
            "Z1 = a. Z2 = a · b · a = aba. Z3 = aba · c · aba = abacaba. Z4 = abacabadabacaba, which has length 15 and uses four letters.",
    },
};

export default module;
