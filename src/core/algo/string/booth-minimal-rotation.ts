/**
 * booth-minimal-rotation.ts – Booth's Algorithm (lexicographically minimal rotation)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a string, Booth's algorithm finds the rotation (cyclic shift) that is
 * lexicographically smallest in O(n) time. It conceptually doubles the string
 * and races two candidate starts `i` and `j`: comparing the rotations offset
 * by offset, the loser is skipped past the mismatch, so every round eliminates
 * at least one candidate and no pair is compared more than O(n) times total.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(1) auxiliary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The doubled string is shown as character boxes.
 *   - The current rotation candidate is YELLOW (comparing).
 *   - The best-known minimal rotation is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The "advance by failure" idea is the same spirit as KMP.
 *   - Minimal rotations matter in string periodicity and necklace problems.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * Build a frame's character entities with per-character states.
 *
 * @param text The (doubled) string.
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
 * The Booth Minimal Rotation generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = task.text ?? "cbbbaaa";

    const n = text.length;
    const doubled = text + text;
    let step = 0;

    // Frame 0: the doubled string.
    yield {
        stepNumber: step,
        entities: makeText(doubled),
        edges: [],
        description: `Finding the minimal rotation of "${text}" using the doubled string.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { comparisons: 0, shifts: 0, best: 0, matches: [] },
    };
    step += 1;

    // Textbook Booth: two candidate starts i and j. Compare the rotations
    // offset by offset; the loser is skipped past the mismatch, so each
    // round eliminates at least one candidate in O(n) total.
    let i = 0;
    let j = 1;
    let comparisons = 0;
    let best = 0; // start of the best rotation found so far

    while (i < n && j < n) {
        let k = 0; // comparison offset within the rotations
        while (k < n && doubled[i + k] === doubled[j + k]) {
            comparisons += 1;
            k += 1;
        }
        comparisons += 1;
        if (k >= n) {
            break;
        }

        const mismatch = (doubled[i + k] as string) > (doubled[j + k] as string);
        const comparedStates = new Map<number, EntityState>([
            [i + k, "comparing"],
            [j + k, "comparing"],
        ]);
        yield {
            stepNumber: step,
            entities: makeText(doubled, comparedStates),
            edges: [],
            description: `Compared ${k} equal character(s); mismatch at offset ${k}: "${doubled[i + k] ?? ""}" vs "${doubled[j + k] ?? ""}".`,
            codeLineNumber: 1,
            layout: "text",
            meta: { comparisons, shifts: 0, best, matches: [] },
        };
        step += 1;

        if (mismatch) {
            // Rotation j is smaller – rotation i is eliminated.
            i = i + k + 1;
            if (i === j) {
                i += 1;
            }
        } else {
            // Rotation i is smaller – rotation j is eliminated.
            j = j + k + 1;
            if (j === i) {
                j += 1;
            }
        }
        yield {
            stepNumber: step,
            entities: makeText(doubled),
            edges: [],
            description: `Rotation ${mismatch ? "i" : "j"} is larger, so it is eliminated by jumping past offset ${k}.`,
            codeLineNumber: 2,
            layout: "text",
            meta: { comparisons, shifts: 0, best, matches: [] },
        };
        step += 1;

        best = Math.min(i, j);

        // Highlight the best rotation window.
        const states = new Map<number, EntityState>();
        for (let t = 0; t < n; t += 1) {
            states.set(best + t, "sorted");
        }
        yield {
            stepNumber: step,
            entities: makeText(doubled, states),
            edges: [],
            description: `Best start is ${best} ("${doubled.slice(best, best + n)}").`,
            codeLineNumber: 3,
            layout: "text",
            meta: { comparisons, shifts: 0, best, matches: [] },
        };
        step += 1;
    }

    const minimal = text.slice(best) + text.slice(0, best);

    yield {
        stepNumber: step,
        entities: makeText(doubled),
        edges: [],
        description: `Minimal rotation: "${minimal}" (starting at index ${best}).`,
        codeLineNumber: 4,
        layout: "text",
        meta: { comparisons, shifts: 0, best, matches: [best], minimalLen: minimal.length },
    };
}

/** The Booth Minimal Rotation module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A string has n rotations and we want the lexicographically smallest one. Booth's algorithm doubles the string and races two candidate starting positions i and j, comparing the rotations offset by offset. At the first mismatch the larger candidate is eliminated by jumping past that point, so each round discards at least one candidate.",
        invariants: [
            "i and j are distinct candidate starts and the true minimal start is never eliminated.",
            "The comparison offset k advances only while the two rotations agree, so every comparison rules out at least one candidate.",
        ],
        correctness:
            "When rotation i is larger than rotation j at offset k, none of the starts from i through i+k can be minimal because j's rotation is smaller and dominates them; jumping i past k is therefore safe. Symmetric reasoning applies to j. With at most n candidates and each eliminated at most once, the surviving start gives the minimal rotation.",
        complexityRationale:
            "Both pointers only move forward and can advance at most n positions in total, so the comparisons sum to O(n). Only a constant number of pointers plus the doubled string are stored, giving O(n) space (O(1) auxiliary beyond the input).",
        uses: [
            "Canonical representation of circular strings and necklaces",
            "Minimal rotation in string periodicity algorithms",
            "Lexicographically minimal string matching",
        ],
        references: [
            "Booth, Lexicographically Least Circular Substring, 1980",
            "Crochemore et al., Algorithms on Strings, chapter on rotations",
        ],
        workedExample:
            'For "cbbbaaa" the doubled string is "cbbbaaacbbbaaa". Racing the candidates quickly discards starts beginning with \'c\' and \'b\' and converges on start 4, which yields the minimal rotation "aaacbbb".',
    },
    id: "booth-minimal-rotation",
    name: "Booth's Minimal Rotation",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    // Rotating "cbbbaaa" minimizes to "aaacbbb"-ish order.
    defaultInput: { text: "cbbbaaa" },
    visualType: "text",
    run,
    pseudocode: [
        "double text to s+s and initialize candidates i and j",
        "compare characters at i+k and j+k while they are equal",
        "eliminate the larger candidate by jumping past offset k",
        "set best to the smaller candidate and repeat until one exceeds the text length",
        "report the minimal rotation and its start index",
    ],
};

export default module;
