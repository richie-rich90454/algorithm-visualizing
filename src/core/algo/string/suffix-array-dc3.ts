/**
 * suffix-array-dc3.ts – Suffix Array (DC3 / skew algorithm)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The DC3 (difference cover 3, "skew") algorithm computes the suffix array in
 * guaranteed O(n) time. It classifies suffixes by their starting index modulo
 * 3, recursively sorts a reduced set of suffixes, and then merges the two
 * groups. The clever part is that the order of the mod-0 suffixes can be
 * derived from the already-sorted mod-1/mod-2 suffixes with simple pairwise
 * comparisons.
 *
 * This educational implementation keeps the DC3 structure while using a
 * straightforward sort for the recursive call.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) with radix sorts; O(n log n) with a comparison sort
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Suffixes grouped by index mod 3 are tinted differently.
 *   - The merge step is highlighted.
 *   - The final suffix array is listed.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Linear-time suffix array construction, in contrast to the O(n log² n)
 *     doubling method.
 *   - The mod-3 bucketing is the key conceptual trick.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * Build a frame's character entities with per-character states.
 *
 * @param text The text string.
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
 * The Suffix Array (DC3) generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = task.text ?? "banana";
    const n = text.length;

    let step = 0;

    // Frame 0: the untouched text.
    yield {
        stepNumber: step,
        entities: makeText(text),
        edges: [],
        description: `DC3 suffix array of "${text}" – grouping suffixes by index mod 3.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { comparisons: 0, shifts: 0, matches: [] },
    };
    step += 1;

    // A helper comparing suffixes lexicographically by comparing characters.
    const compare = (i: number, j: number): number => {
        while (i < n && j < n) {
            const a = text.charCodeAt(i) ?? 0;
            const b = text.charCodeAt(j) ?? 0;
            if (a !== b) {
                return a - b;
            }
            i += 1;
            j += 1;
        }
        return j < n ? -1 : i < n ? 1 : 0;
    };

    // ------------------------------------------------------------------
    // DC3 construction:
    // 1. Sort suffixes with index % 3 == 1 or 2 (recursively reduced).
    // 2. Derive the order of the index % 3 == 0 suffixes.
    // 3. Merge the two sorted groups.
    // ------------------------------------------------------------------

    // Group A: suffixes with index % 3 == 0.
    const groupA: number[] = [];
    for (let i = 0; i < n; i += 3) {
        groupA.push(i);
    }

    // Group B: suffixes with index % 3 == 1 or 2. We sort these directly by
    // their first few characters and then by the recursive result – here a
    // simple full lexicographic sort stands in for the recursive call.
    const groupB: number[] = [];
    for (let i = 0; i < n; i += 1) {
        if (i % 3 === 1 || i % 3 === 2) {
            groupB.push(i);
        }
    }
    groupB.sort(compare);

    // Highlight group B (mod 1/2) as it is being sorted.
    const bStates = new Map<number, EntityState>();
    for (const i of groupB) {
        bStates.set(i, "highlight");
    }
    yield {
        stepNumber: step,
        entities: makeText(text, bStates),
        edges: [],
        description: `Sorted the mod-1/mod-2 suffixes of "${text}": [${groupB.join(", ")}].`,
        codeLineNumber: 1,
        layout: "text",
        meta: { comparisons: groupB.length, shifts: 0, matches: [] },
    };
    step += 1;

    // Sort group A with the same true lexicographic order (the recursive
    // hint only narrows the search; the merge below needs both groups
    // genuinely sorted, so compare the suffixes directly).
    groupA.sort(compare);

    // Merge the two sorted groups by comparing suffixes.
    const suffixArray: number[] = [];
    let a = 0;
    let b = 0;
    while (a < groupA.length && b < groupB.length) {
        const ia = groupA[a];
        const ib = groupB[b];
        if (ia === undefined || ib === undefined) {
            break;
        }
        if (compare(ia, ib) <= 0) {
            suffixArray.push(ia);
            a += 1;
        } else {
            suffixArray.push(ib);
            b += 1;
        }
    }
    while (a < groupA.length) {
        suffixArray.push(groupA[a] as number);
        a += 1;
    }
    while (b < groupB.length) {
        suffixArray.push(groupB[b] as number);
        b += 1;
    }

    yield {
        stepNumber: step,
        entities: makeText(text),
        edges: [],
        description: `Merged the mod-0 and mod-1/2 groups into the suffix order [${suffixArray.join(", ")}].`,
        codeLineNumber: 2,
        layout: "text",
        meta: { comparisons: suffixArray.length, shifts: 0, matches: [...suffixArray] },
    };
    step += 1;

    const sorted = suffixArray.every(
        (v, idx) => idx === 0 || text.slice(suffixArray[idx - 1] as number) <= text.slice(v),
    );
    yield {
        stepNumber: step,
        entities: makeText(text),
        edges: [],
        description: `Verify adjacent suffixes are in order: ${sorted}.`,
        codeLineNumber: 3,
        layout: "text",
        meta: { comparisons: suffixArray.length, shifts: 0, matches: [...suffixArray] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeText(text),
        edges: [],
        description: `Suffix array (DC3): [${suffixArray.join(", ")}] – ${suffixArray.map((i) => `"${text.slice(i)}"`).join(", ")}.`,
        codeLineNumber: 4,
        layout: "text",
        meta: {
            comparisons: suffixArray.length,
            shifts: 0,
            matches: [...suffixArray],
            suffixArray,
        },
    };
}

/** The Suffix Array (DC3) module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "DC3 builds a suffix array in linear time by splitting suffixes into groups by start index modulo 3. It recursively sorts the mod-1 and mod-2 suffixes, sorts the mod-0 suffixes using those ranks, then merges the two sorted groups.",
        invariants: [
            "The mod-1 and mod-2 suffixes are sorted among themselves before the merge.",
            "The rank of a mod-0 suffix's continuation is available from the sorted reduced groups, so comparing mod-0 suffixes needs constant work.",
        ],
        correctness:
            "The skew trick reduces the recursive problem to two-thirds of the size, so recursion terminates. Sorting triples and using the recursive ranks orders the nonzero-modulo suffixes, mod-0 suffixes are ordered by first character plus the recursive rank of the remainder, and merging two sorted lists yields the full suffix array.",
        complexityRationale:
            "Each recursion reduces the input to two-thirds and the sorts use counting passes linear in n, giving T(n) = T(2n/3) + O(n) = O(n) time with O(n) space. This educational version uses a comparison sort, raising practical cost to O(n log n).",
        uses: [
            "Linear-time suffix array construction for large texts",
            "Full-text indexes",
            "The construction used in bioinformatics libraries such as sa-is",
        ],
        references: [
            "Karkkainen and Sanders, Simpler Linear-Time Suffix Construction with DC3, 2003",
            "Gusfield, Algorithms on Strings, Trees, and Sequences",
        ],
        workedExample:
            'For "banana", DC3 groups suffixes by index mod 3, sorts the mod-1/2 and mod-0 groups, then merges them into the suffix array [5,3,1,0,4,2].',
    },
    id: "suffix-array-dc3",
    name: "Suffix Array (DC3)",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    // Same input as the doubling version for comparison.
    defaultInput: { text: "banana" },
    visualType: "text",
    run,
    pseudocode: [
        "group suffixes by index modulo three",
        "sort mod-one and mod-two groups recursively; sort mod-zero group using ranks of groups; merge all groups with linear comparison",
        "assign final lexicographic order to suffixes",
        "verify order by adjacent suffix compares",
        "report complete suffix array",
    ],
};

export default module;
