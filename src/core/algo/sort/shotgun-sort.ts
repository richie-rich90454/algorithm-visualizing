/**
 * shotgun-sort.ts - Shotgun Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Shotgun sort treats the array like a row of clay pigeons. Each shell fires a
 * spread of pellets at random position pairs; when a pellet hits an inverted
 * pair, the two values trade places. Because every accepted hit removes at
 * least one inversion, the array drifts toward order. The joke is the method:
 * it is a random search dressed up as brute force, and it can always miss.
 *
 * The spread is driven by a seeded generator so the replay is deterministic,
 * and a blast cap keeps the run finite. An exhausted cap is reported honestly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^4) expected; unbounded in the worst case
 *   Space: O(n) for the working copy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Pellets that hit an inverted pair flash GREEN (swapped).
 *   - The array between blasts is YELLOW (comparing).
 *   - The final sorted array is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Not stable, not adaptive, not practical.
 *   - Every swap strictly decreases the inversion count.
 *   - Deterministic for a given input, seed, and blast cap.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ShotgunInput {
    values?: number[];
    seed?: number;
    pellets?: number;
    maxBlasts?: number;
}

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

/** True when the array is nondecreasing. */
function isSorted(arr: number[]): boolean {
    return arr.every((value, index) => index === 0 || (arr[index - 1] as number) <= value);
}

/**
 * The Shotgun Sort generator.
 *
 * @param input Either an array of numbers or a configuration object.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task: ShotgunInput = Array.isArray(input)
        ? { values: input as number[] }
        : ((input as ShotgunInput | null) ?? {});
    const arr = Array.isArray(task.values) ? [...task.values] : [5, 1, 4, 2, 3];
    const n = arr.length;
    const seed = typeof task.seed === "number" ? task.seed >>> 0 : 20240607;
    const pellets =
        typeof task.pellets === "number" ? Math.max(1, Math.floor(task.pellets)) : Math.max(4, n);
    const maxBlasts =
        typeof task.maxBlasts === "number" ? Math.max(0, Math.floor(task.maxBlasts)) : 5000;
    const random = mulberry32(seed || 1);

    let step = 0;
    let blasts = 0;
    let hits = 0;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(arr, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { blasts, hits, pellets, sorted: isSorted(arr), maxBlasts },
    });

    yield frame(new Map(), `Shotgun sort: ${n} target(s), ${pellets} pellet(s) per shell.`, 0);

    while (!isSorted(arr) && blasts < maxBlasts) {
        yield frame(
            new Map<number, EntityState>(arr.map((_, index) => [index, "comparing"])),
            `Shell ${blasts + 1}: drawing ${pellets} pellet targets from the seeded generator.`,
            1,
        );

        const struck = new Map<number, EntityState>();
        for (let pellet = 0; pellet < pellets; pellet += 1) {
            const i = Math.floor(random() * n);
            const j = Math.floor(random() * n);
            if (i === j) {
                continue;
            }
            const lo = Math.min(i, j);
            const hi = Math.max(i, j);
            if ((arr[lo] as number) > (arr[hi] as number)) {
                const a = arr[lo] as number;
                const b = arr[hi] as number;
                arr[lo] = b;
                arr[hi] = a;
                hits += 1;
                struck.set(lo, "swapped");
                struck.set(hi, "swapped");
            }
        }
        blasts += 1;

        yield frame(
            struck,
            `Blast ${blasts}: ${struck.size} position(s) hit an inverted pair and were swapped.`,
            2,
        );

        if (isSorted(arr)) {
            yield frame(
                new Map<number, EntityState>(arr.map((_, index) => [index, "sorted"])),
                `Direct hit after ${blasts} blast(s) - the array is sorted.`,
                3,
            );
        }
    }

    const done = isSorted(arr);
    yield frame(
        new Map<number, EntityState>(arr.map((_, index) => [index, done ? "sorted" : "idle"])),
        done
            ? `Done after ${blasts} blast(s) and ${hits} swap(s).`
            : `Out of shells after ${blasts} blast(s); the array is still out of order.`,
        4,
    );
}

/** The Shotgun Sort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Fire a spread of pellets at random pairs of positions. Whenever a pellet hits a pair that is out of order, swap the two values. Keep firing until the row is in order. It is a random search that at least never makes the disorder worse.",
        invariants: [
            "The multiset of values never changes because the only write is a swap.",
            "A swap happens only when the left value is strictly greater than the right value.",
            "The inversion count strictly decreases on every swap.",
        ],
        correctness:
            "Each accepted hit removes at least one inversion and creates none, so the inversion count is monotonically decreasing. If the array is not sorted an inverted pair exists, and a spread of random pellets hits it with probability bounded away from zero, so the process succeeds with probability one. The seeded generator plus the blast cap make the replay finite; the cap is reported honestly when it is reached.",
        complexityRationale:
            "There are at most n(n-1)/2 inversions. A blast of n pellets finds an inverted pair with probability about 1/n, so roughly n blasts are needed per unit of progress, and each blast costs O(n). That gives the rough expected bound O(n^4). The worst case is unbounded because the pellets can miss forever. Only the working array is stored, O(n) space.",
        uses: [
            "A parable about randomized search that only ever improves",
            "Teaching inversion counts and monotone progress",
            "A visual contrast with bogo sort, which can move backward",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.1 (inversions)",
            "Sedgewick and Wayne, Algorithms, Chapter 2 (sorting)",
            "Wikipedia, Bogosort",
        ],
        workedExample:
            "For [5, 1, 4, 2, 3] a pellet hits positions 0 and 1: 5 > 1, so they swap to [1, 5, 4, 2, 3]. Another hits 1 and 2: 5 > 4, giving [1, 4, 5, 2, 3]. Hits on inverted pairs keep reducing the disorder until [1, 2, 3, 4, 5] remains.",
    },
    id: "shotgun-sort",
    name: "Shotgun Sort",
    category: "sorting",
    complexity: { time: "O(n^4) expected", space: "O(n)" },
    defaultInput: { values: [5, 1, 4, 2, 3], seed: 20240607, pellets: 8, maxBlasts: 5000 },
    visualType: "array",
    run,
    pseudocode: [
        "start: copy A, seed the generator, blasts ← 0",
        "load a shell: draw pellet targets from the seeded generator",
        "fire: swap every targeted pair that is out of order",
        "if A is sorted, stop; otherwise reload",
        "done: report the sorted array or the exhausted shell count",
    ],
};

export default module;
