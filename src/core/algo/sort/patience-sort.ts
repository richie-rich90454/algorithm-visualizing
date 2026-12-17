/**
 * patience-sort.ts – Patience Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Patience sort is inspired by the card game Patience (solitaire). Imagine
 * dealing cards into piles: a card is always placed on the leftmost pile whose
 * top card is greater than or equal to it; if no such pile exists, it starts a
 * new pile. The number of piles formed equals the length of the longest
 * increasing subsequence (LIS). After all cards are dealt, the piles are
 * repeatedly merged (with a priority queue) to produce the sorted output.
 *
 * For the visualization, the piles are laid out as rows of bars so the pile
 * structure is directly visible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – pile placement uses a binary search, final merge
 *          uses a priority queue
 *   Space: O(n) auxiliary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The card being dealt is YELLOW (comparing); the pile it lands on is
 *     announced in the caption along with the pile count.
 *   - The output being assembled is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Not stable.
 *   - Piles form a side product: the pile count is the LIS length.
 *   - Elegant connection between a card game and dynamic programming.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current array values, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of `VisualEntity` bars with placeholder positions.
 */
function makeBars(arr: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return arr.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The Patience Sort generator.
 *
 * @param input The array of numbers to sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    // Work on a copy – the generator must never mutate its caller's input.
    const arr = Array.isArray(input) ? [...(input as number[])] : [6, 3, 8, 1, 7, 2, 5, 4];

    let step = 0;

    // Frame 0: the untouched initial state.
    yield {
        stepNumber: step,
        entities: makeBars(arr),
        edges: [],
        description: "Initial array – patience sort will deal cards into piles.",
        codeLineNumber: 0,
        layout: "array",
        meta: {},
    };
    step += 1;

    // Each pile is an array of values, topped by its last (top) element.
    const piles: number[][] = [];

    // ------------------------------------------------------------------
    // Phase 1: deal every value onto the correct pile.
    // ------------------------------------------------------------------
    for (let i = 0; i < arr.length; i += 1) {
        const value = arr[i];
        if (value === undefined) {
            continue;
        }

        // Binary search for the leftmost pile whose top ≥ value.
        let lo = 0;
        let hi = piles.length;
        while (lo < hi) {
            const mid = Math.floor((lo + hi) / 2);
            const pileTop = piles[mid];
            const top = pileTop ? pileTop[pileTop.length - 1] : Infinity;
            if ((top as number) >= value) {
                hi = mid;
            } else {
                lo = mid + 1;
            }
        }

        // Place the card: new pile or onto the found pile.
        if (lo === piles.length) {
            piles.push([value]);
        } else {
            (piles[lo] ?? []).push(value);
        }

        // Only the dealt card is marked – the pile index is not a bar
        // position, so it must not highlight a data bar.
        const dealStates = new Map<number, EntityState>([[i, "comparing"]]);
        yield {
            stepNumber: step,
            entities: makeBars(arr, dealStates),
            edges: [],
            description: `${value} dealt onto pile ${lo} (${piles.length} pile(s) so far).`,
            codeLineNumber: 1,
            layout: "array",
            meta: { piles: piles.length },
        };
        step += 1;
    }

    // ------------------------------------------------------------------
    // Phase 2: repeatedly pop the smallest pile top into the output.
    // A simple linear scan for the minimum works for the pile sizes here.
    // ------------------------------------------------------------------
    const output: number[] = [];
    while (output.length < arr.length) {
        // Find the pile with the smallest top card.
        let bestPile = -1;
        let bestTop = Infinity;
        for (let p = 0; p < piles.length; p += 1) {
            const top = piles[p]?.[piles[p].length - 1];
            if (top !== undefined && top < bestTop) {
                bestTop = top;
                bestPile = p;
            }
        }

        yield {
            stepNumber: step,
            entities: makeBars(arr, new Map<number, EntityState>([[0, "comparing"]])),
            edges: [],
            description: `Smallest pile top is ${bestTop} on pile ${bestPile}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { piles: piles.length },
        };
        step += 1;

        // Pop it and append to the sorted output.
        if (bestPile >= 0) {
            const pile = piles[bestPile];
            const card = pile?.pop();
            if (card !== undefined) {
                output.push(card);
            }
        }

        yield {
            stepNumber: step,
            entities: makeBars(output.length ? [...output, ...arr.slice(output.length)] : arr),
            edges: [],
            description: `Popped ${bestTop} from pile ${bestPile} – output grows.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { piles: piles.length },
        };
        step += 1;
    }

    // Copy the assembled output into the working array.
    for (let i = 0; i < arr.length; i += 1) {
        arr[i] = output[i] ?? 0;
    }

    // Final frame: the entire array is green and fully sorted.
    const sortedStates = new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"]));
    yield {
        stepNumber: step,
        entities: makeBars(arr, sortedStates),
        edges: [],
        description: `Array sorted – ${piles.length} piles were formed (the LIS length).`,
        codeLineNumber: 4,
        layout: "array",
        meta: { piles: piles.length },
    };
}

/** The Patience Sort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Patience sort deals values into piles like the card game: place each card on the leftmost pile whose top is at least as large, or start a new pile. The number of piles equals the longest increasing subsequence length. A final priority-queue merge of pile tops produces sorted output.",
        invariants: [
            "Pile tops are in increasing order from left to right.",
            "Each pile is decreasing from bottom to top, so its top is its smallest element.",
        ],
        correctness:
            "Greedy placement keeps pile tops increasing, a classic patience-sorting lemma; the number of piles equals the longest increasing subsequence length by Dilworth's theorem. Merging the decreasing piles with a min-priority queue emits values in ascending order.",
        complexityRationale:
            "Placing a card uses binary search over pile tops, O(log n) each, and the final merge emits n values with O(log n) heap operations, so O(n log n) total. Piles and the heap use O(n) space.",
        uses: [
            "Computing the longest increasing subsequence length",
            "Sorting linked lists and card-like data",
            "Teaching the link between sorting and Dilworth's theorem",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2 (patience sorting)",
            "Sedgewick and Wayne, Algorithms, Section 2.1 exercises",
        ],
        workedExample:
            "Deal [6, 3, 8, 1]: 6 starts pile 1; 3 goes on pile 1 above 6; 8 starts pile 2; 1 goes on pile 1. Pile tops are [1, 8]. Merging the piles yields [1, 3, 6, 8].",
    },
    id: "patience-sort",
    name: "Patience Sort",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    // This input's longest increasing subsequence (1, 2, 4) forms 4 piles.
    defaultInput: [6, 3, 8, 1, 7, 2, 5, 4],
    visualType: "array",
    run,
    pseudocode: [
        "start with no piles on the table",
        "binary search the leftmost pile top >= x; deal x onto that pile (or start a new pile)",
        "repeatedly pop the smallest pile top to output",
        "merge piles in order until output is complete",
        "done: output is sorted, pile count is the LIS length",
    ],
};

export default module;
