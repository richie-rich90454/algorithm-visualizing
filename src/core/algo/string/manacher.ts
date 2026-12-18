/**
 * manacher.ts – Manacher's Algorithm (longest palindromic substring)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Manacher's algorithm finds the longest palindromic substring in linear
 * time. It inserts sentinel characters (#) between every pair of characters
 * (and at the ends) so every palindrome becomes odd-length, then computes
 * `arm[i]` – the radius of the palindrome centered at i – using the symmetric
 * mirror property of palindromes to reuse previously computed radii.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – each center is visited a constant number of times
 *   Space: O(n) for the arm array
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The palindrome center being processed is YELLOW (comparing).
 *   - The palindrome arm is PINK (highlight).
 *   - The longest palindrome found is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The mirror-reuse trick is the heart to teach.
 *   - Handles even palindromes cleanly thanks to the sentinel characters.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * Build a frame's character entities with per-character states.
 *
 * @param text The processed (sentinel-padded) string.
 * @param states Optional index → state overrides.
 * @returns Character entities for the text layout.
 */
function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

/**
 * The Manacher generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = (typeof task.text === "string" ? task.text : "babadcdabab").slice(0, 400);

    let step = 0;
    let comparisons = 0;

    // Frame 0: the untouched text.
    yield {
        stepNumber: step,
        entities: makeText(text),
        edges: [],
        description: `Finding the longest palindromic substring of "${text}".`,
        codeLineNumber: 0,
        layout: "text",
        meta: { comparisons, shifts: 0, matches: [] },
    };
    step += 1;

    // Build the sentinel-padded string.
    const padded = `#${text.split("").join("#")}#`;
    const n = padded.length;
    const arm = new Array<number>(n).fill(0);

    let center = 0;
    let right = 0;

    for (let i = 0; i < n; i += 1) {
        // Initialize the arm from the mirror property.
        if (i < right) {
            const mirror = 2 * center - i;
            arm[i] = Math.min(right - i, arm[mirror] ?? 0);
        }

        // Expand the palindrome centered at i.
        while (
            i - (arm[i] ?? 0) - 1 >= 0 &&
            i + (arm[i] ?? 0) + 1 < n &&
            padded[i - (arm[i] ?? 0) - 1] === padded[i + (arm[i] ?? 0) + 1]
        ) {
            comparisons += 1;
            arm[i] = (arm[i] ?? 0) + 1;
        }
        comparisons += 1;

        // Extend the window when this palindrome reaches beyond `right`.
        if (i + (arm[i] ?? 0) > right) {
            center = i;
            right = i + (arm[i] ?? 0);
        }

        // Highlight the palindrome arm around the current center.
        const states = new Map<number, EntityState>();
        for (let k = i - (arm[i] ?? 0); k <= i + (arm[i] ?? 0); k += 1) {
            states.set(k, "highlight");
        }
        states.set(i, "comparing");

        yield {
            stepNumber: step,
            entities: makeText(padded, states),
            edges: [],
            description: `Center ${i}: palindrome radius ${arm[i]} (centered on "${padded[i]}").`,
            codeLineNumber: right === i + (arm[i] ?? 0) && center === i ? 2 : 1,
            layout: "text",
            meta: { comparisons, shifts: 0, matches: [] },
        };
        step += 1;
    }

    // Find the center with the largest arm; convert back to the original string.
    let bestCenter = 0;
    let bestArm = 0;
    for (let i = 0; i < n; i += 1) {
        if ((arm[i] ?? 0) > bestArm) {
            bestArm = arm[i] ?? 0;
            bestCenter = i;
        }
    }

    // Reconstruct the longest palindrome in the padded string.
    const startPadded = bestCenter - bestArm;
    const endPadded = bestCenter + bestArm;
    const longest = padded
        .slice(startPadded, endPadded + 1)
        .split("")
        .filter((c) => c !== "#")
        .join("");

    // Highlight the longest palindrome.
    const finalStates = new Map<number, EntityState>();
    for (let k = startPadded; k <= endPadded; k += 1) {
        finalStates.set(k, "sorted");
    }

    yield {
        stepNumber: step,
        entities: makeText(padded, finalStates),
        edges: [],
        description: `Best center ${bestCenter} has radius ${bestArm}, the widest palindrome.`,
        codeLineNumber: 3,
        layout: "text",
        meta: { comparisons, shifts: 0, matches: [] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeText(padded, finalStates),
        edges: [],
        description: `Longest palindromic substring: "${longest}".`,
        codeLineNumber: 4,
        layout: "text",
        meta: { comparisons, shifts: 0, matches: [longest], longestLen: longest.length },
    };
}

/** The Manacher module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Manacher finds the longest palindromic substring in linear time. It inserts separators between characters so every palindrome has an odd center, then computes an arm radius for each center, reusing the mirror of a center that lies inside the current rightmost palindrome.",
        invariants: [
            "The window from center to center plus arm is the palindrome centered at i that reaches furthest right so far.",
            "For any i inside that window, arm[i] is at least the smaller of the mirror's arm and the distance to the right boundary.",
        ],
        correctness:
            "Palindromes are symmetric, so a mirror center inside the current palindrome has the same arm unless it would cross the boundary, in which case the boundary caps it. Starting from that lower bound and expanding outward finds the true arm, and since the right boundary only moves forward the total expansions are linear.",
        complexityRationale:
            "Each center's arm is initialized in O(1) from the mirror and each compared pair advances the right boundary, so total comparisons are O(n) on the padded string. The arm array and padded string use O(n) space.",
        uses: [
            "Longest palindromic substring in linear time",
            "Palindrome queries in strings and genomes",
            "Preprocessing for palindrome-based indexes",
        ],
        references: [
            "Manacher, A New Linear-Time On-Line Algorithm for Finding the Smallest Initial Palindrome, 1975",
            "Gusfield, Algorithms on Strings, Trees, and Sequences",
        ],
        workedExample:
            "For \"babadcdabab\", after padding with '#', the text is itself a palindrome, so the center on the middle 'c' expands all the way to both ends with radius 11; the largest arm reconstructs \"babadcdabab\".",
    },
    id: "manacher",
    name: "Manacher",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    // Contains several palindromes; the whole text is one, so the longest is the text itself.
    defaultInput: { text: "babadcdabab" },
    visualType: "text",
    run,
    pseudocode: [
        "transform string with separators for uniform centers",
        "initialize center and right boundary of mirror box; mirror radius from symmetric center when inside box; expand around center while characters match",
        "update center and boundary on wider palindrome",
        "track longest radius across all centers",
        "report longest palindromic substring",
    ],
};

export default module;
