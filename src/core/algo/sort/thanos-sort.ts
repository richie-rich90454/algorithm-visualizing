/**
 * thanos-sort.ts – Thanos Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Thanos sort is a deliberately wasteful probabilistic sort. While the array
 * is not sorted, it "snaps": a uniformly random half of the positions is kept
 * and the other half vanishes. The survivors keep their relative order, so the
 * array shrinks until the remaining subsequence happens to be sorted. The
 * output is always a sorted subsequence of the input, but many values are
 * lost. A seeded generator makes the run reproducible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) expected – the sizes n + n/2 + n/4 + … sum to 2n
 *   Space: O(n) for the surviving arrays
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Survivors of a snap are PINK (highlight).
 *   - Removed elements flash RED (error) on the snap frame.
 *   - The final sorted survivors are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Destructive: it does not preserve the input multiset.
 *   - Terminates: each snap keeps at most half, and a one-element array is
 *     always sorted.
 *   - Useful only as a teaching joke about probabilistic algorithms.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the array of bar entities for a frame.
 *
 * @param arr The current array values, in display order.
 * @param states Optional index → state overrides for this frame.
 * @returns An array of bars with unset positions for the layout engine to fill.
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

/** A small deterministic PRNG (mulberry32). */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * The Thanos Sort generator.
 *
 * @param input The array of numbers to (partially) sort.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    let arr = Array.isArray(input) ? [...(input as number[])] : [42, 7, 19, 3, 88, 15, 60, 1];

    let step = 0;
    let round = 0;
    let removed = 0;

    // The seed depends only on the input, so repeated runs agree exactly.
    const seed = (arr.length * 2654435761 + arr.reduce((sum, value) => sum + value, 0)) >>> 0;
    const random = mulberry32(seed);

    const isSorted = (values: number[]): boolean =>
        values.every((value, index) => index === 0 || (values[index - 1] as number) <= value);

    const frame = (
        values: number[],
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(values, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { round, survivors: values.length, removed },
    });

    yield frame(arr, new Map(), "Initial array – the snap has not happened yet.", 0);

    while (!isSorted(arr) && arr.length > 1) {
        yield frame(
            arr,
            new Map(),
            `Round ${round + 1}: the array is not sorted, so half must go.`,
            1,
        );

        // Choose half of the positions uniformly at random.
        const positions = arr.map((_, index) => index);
        for (let i = positions.length - 1; i > 0; i -= 1) {
            const j = Math.floor(random() * (i + 1));
            const a = positions[i] as number;
            const b = positions[j] as number;
            positions[i] = b;
            positions[j] = a;
        }
        const keepCount = Math.max(1, Math.ceil(arr.length / 2));
        const keep = new Set(positions.slice(0, keepCount));

        const snapStates = new Map<number, EntityState>();
        for (let i = 0; i < arr.length; i += 1) {
            snapStates.set(i, keep.has(i) ? "highlight" : "error");
        }
        const survivors = arr.filter((_, index) => keep.has(index));
        removed += arr.length - survivors.length;
        yield frame(
            arr,
            snapStates,
            `Snap: keep ${survivors.length} of ${arr.length} elements, remove ${arr.length - survivors.length}.`,
            2,
        );

        arr = survivors;
        round += 1;
    }

    yield frame(
        arr,
        new Map(),
        `Loop finished after ${round} round(s); the survivors are sorted.`,
        3,
    );

    const doneStates = new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"]));
    yield frame(
        arr,
        doneStates,
        `Done: ${arr.length} survivor(s) are sorted after ${round} snap(s); ${removed} value(s) were removed.`,
        4,
    );
}

/** The Thanos Sort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If the array is not sorted, delete a random half and try again. The survivors stay in order, so eventually the remaining subsequence is sorted. It is a joke algorithm that trades correctness of the multiset for a fast, funny termination.",
        invariants: [
            "The current array is always a subsequence of the original input.",
            "The array length strictly decreases on every snap.",
            "The final array is sorted.",
        ],
        correctness:
            "Each snap keeps at most half of the elements in their original order, so the current array stays a subsequence. Since the length strictly decreases and a one-element array is sorted, the loop terminates. The exit condition guarantees the survivors are sorted, though values may be missing.",
        complexityRationale:
            "One snap costs linear time in the current length. The lengths form a geometric series n + n/2 + n/4 + …, which sums to 2n, so the expected total work is O(n). The surviving arrays use O(n) space.",
        uses: [
            "A cautionary example of a probabilistic sort that loses data",
            "Teaching seeded randomness and reproducibility",
            "Illustrating subspace invariants in a visualizer",
        ],
        references: [
            "Marvel Studios, Avengers: Infinity War (the snap, as popular culture)",
            "Knuth, The Art of Computer Programming, Vol. 3, sorting humor",
        ],
        workedExample:
            "For [42, 7, 19, 3], a snap might keep positions 1 and 3, leaving [7, 3]. That is unsorted, so another snap keeps one element, say [7]. A single element is sorted, and the run ends with [7].",
    },
    id: "thanos-sort",
    name: "Thanos Sort",
    category: "sorting",
    complexity: { time: "O(n) expected", space: "O(n)" },
    defaultInput: [42, 7, 19, 3, 88, 15, 60, 1],
    visualType: "array",
    run,
    pseudocode: [
        "start: copy the array and set round ← 0",
        "while the array is not sorted: choose ⌈n/2⌉ positions uniformly at random",
        "snap: keep only the chosen elements, preserving their order",
        "repeat until sorted, at most n rounds",
        "done: the survivors are sorted (the universe where they are)",
    ],
};

export default module;
