/**
 * anagram-substring-search.ts – Anagram (permutation) substring search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Finds every position where a window of the text is an anagram of the
 * pattern, meaning the two contain the same characters with the same
 * multiplicities in some order. A frequency table over the pattern is
 * compared with a frequency table over a sliding window of the text, so the
 * whole scan costs O(n + m) instead of sorting every window.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + m) – each character enters and leaves the window once
 *   Space: O(alphabet) for the two frequency tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current window is PINK (highlight).
 *   - A matching window turns GREEN (sorted).
 *   - The character about to leave the window is YELLOW (comparing).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * Build a frame's character entities with per-character states.
 *
 * @param text The text string.
 * @param states Optional index -> state overrides.
 * @returns Character entities for the text layout.
 */
function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

/**
 * Count the characters of a string.
 *
 * @param text The string to count.
 * @returns A map from character to multiplicity.
 */
function countChars(text: string): Map<string, number> {
    const counts = new Map<string, number>();
    for (const char of text) {
        counts.set(char, (counts.get(char) ?? 0) + 1);
    }
    return counts;
}

/**
 * Decide whether two frequency maps are equal.
 *
 * @param a First map.
 * @param b Second map.
 * @returns True when every key has the same count.
 */
function sameCounts(a: Map<string, number>, b: Map<string, number>): boolean {
    if (a.size !== b.size) return false;
    for (const [key, value] of a) {
        if (b.get(key) !== value) return false;
    }
    return true;
}

/**
 * The anagram substring search generator.
 *
 * @param input `{ text, pattern }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; pattern?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "cbaebabacd";
    const pattern = typeof task.pattern === "string" ? task.pattern : "abc";
    const m = pattern.length;
    const n = text.length;

    const matches: number[] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeText(text),
        edges: [],
        description: `Searching "${text}" for anagrams of "${pattern}".`,
        codeLineNumber: 0,
        layout: "text",
        meta: { windowStart: 0, matches: [] },
    };
    step += 1;

    const target = countChars(pattern);

    if (m === 0 || m > n) {
        yield {
            stepNumber: step,
            entities: makeText(text),
            edges: [],
            description:
                m === 0
                    ? "The pattern is empty, so there is nothing to match."
                    : `The pattern "${pattern}" is longer than the text.`,
            codeLineNumber: 5,
            layout: "text",
            meta: { windowStart: 0, matches: [] },
        };
        return;
    }

    const windowCounts = countChars(text.slice(0, m));
    const firstWindow = new Map<number, EntityState>();
    for (let index = 0; index < m; index += 1) firstWindow.set(index, "highlight");

    yield {
        stepNumber: step,
        entities: makeText(text, firstWindow),
        edges: [],
        description: `Count the first window "${text.slice(0, m)}".`,
        codeLineNumber: 1,
        layout: "text",
        meta: { windowStart: 0, matches: [] },
    };
    step += 1;

    for (let start = 0; start + m <= n; start += 1) {
        const states = new Map<number, EntityState>();
        for (let index = start; index < start + m; index += 1) states.set(index, "highlight");

        const equal = sameCounts(windowCounts, target);
        yield {
            stepNumber: step,
            entities: makeText(text, states),
            edges: [],
            description: `Compare window [${start}, ${start + m}) "${text.slice(start, start + m)}" with the pattern counts: ${
                equal ? "equal" : "different"
            }.`,
            codeLineNumber: 3,
            layout: "text",
            meta: { windowStart: start, matches: [...matches] },
        };
        step += 1;

        if (equal) {
            matches.push(start);
            const matchedStates = new Map<number, EntityState>();
            for (let index = start; index < start + m; index += 1)
                matchedStates.set(index, "sorted");
            yield {
                stepNumber: step,
                entities: makeText(text, matchedStates),
                edges: [],
                description: `Window at ${start} is an anagram of "${pattern}".`,
                codeLineNumber: 4,
                layout: "text",
                meta: { windowStart: start, matches: [...matches] },
            };
            step += 1;
        }

        if (start + m < n) {
            const leaving = text[start] as string;
            const entering = text[start + m] as string;
            windowCounts.set(leaving, (windowCounts.get(leaving) ?? 0) - 1);
            if ((windowCounts.get(leaving) ?? 0) === 0) windowCounts.delete(leaving);
            windowCounts.set(entering, (windowCounts.get(entering) ?? 0) + 1);

            const slideStates = new Map<number, EntityState>();
            slideStates.set(start, "comparing");
            for (let index = start + 1; index <= start + m; index += 1)
                slideStates.set(index, "highlight");

            yield {
                stepNumber: step,
                entities: makeText(text, slideStates),
                edges: [],
                description: `Slide: remove "${leaving}", add "${entering}".`,
                codeLineNumber: 2,
                layout: "text",
                meta: { windowStart: start + 1, matches: [...matches] },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeText(text),
        edges: [],
        description:
            matches.length === 0
                ? `No anagram of "${pattern}" occurs in the text.`
                : `Anagrams of "${pattern}" start at ${matches.join(", ")}.`,
        codeLineNumber: 5,
        layout: "text",
        meta: { windowStart: n, matches: [...matches] },
    };
}

/** The anagram substring search module, registered with the engine. */
const module: AlgorithmModule = {
    id: "anagram-substring-search",
    name: "Anagram Substring Search",
    category: "string",
    complexity: { time: "O(n + m)", space: "O(alphabet)" },
    defaultInput: { text: "cbaebabacd", pattern: "abc" },
    visualType: "text",
    run,
    pseudocode: [
        "count the characters of the pattern",
        "count the characters in the first window of the text",
        "slide the window by removing the left character and adding the right one",
        "compare the window counts with the pattern counts",
        "record the window start when the counts match",
        "done: report every anagram position",
    ],
    education: {
        intuition:
            "Two strings are anagrams exactly when their character counts agree. Keeping a count for a fixed-size window lets us test each position in constant time and update the window by one removal and one insertion.",
        invariants: [
            "The window counts always describe text[start, start + m).",
            "A window is reported exactly when its counts equal the pattern counts.",
        ],
        correctness:
            "The window counts are maintained incrementally: removing the character that leaves and adding the character that enters keeps them equal to the multiset of the current window. Two windows have equal counts exactly when they are permutations of each other, so every reported start is an anagram position and every anagram position is reported.",
        complexityRationale:
            "Each of the n - m + 1 windows is compared in O(alphabet) time and each slide touches two characters, so the scan is O(n + m) once the pattern is counted. The two frequency tables need O(alphabet) space.",
        uses: [
            "Finding permutation matches in DNA or text streams",
            "Detecting repeated multisets in logs and event windows",
            "Teaching the fixed-size sliding window technique",
        ],
        references: [
            "Sedgewick and Wayne, Algorithms, 4th edition, Substring Search chapter",
            "Cormen, Leiserson, Rivest and Stein, Introduction to Algorithms, string matching chapter",
        ],
        workedExample:
            'For text "cbaebabacd" and pattern "abc", the window at 0 is "cba" and the window at 6 is "bac"; both are anagrams, so the result is [0, 6].',
    },
};

export default module;
