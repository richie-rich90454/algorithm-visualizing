/**
 * bogobogosort.ts - Bogobogosort (recursive bogo sort)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Bogobogosort is bogo sort with a recursive twist. To sort a block of n
 * elements it first bogo-sorts the first n-1 elements, then checks whether the
 * whole block is sorted. If not, it shuffles the whole block and bogo-sorts the
 * prefix again. The recursion makes an already hopeless algorithm dramatically
 * worse, which is the entire joke.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · n!) expected; unbounded in the worst case
 *   Space: O(n) for the working copy and the recursion stack
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The active prefix is BLUE (active).
 *   - The block being scanned is YELLOW (comparing).
 *   - A completed shuffle flashes GREEN (swapped).
 *   - A sorted block is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Not stable, not adaptive, not practical.
 *   - Almost surely terminates with random shuffles; this module caps the
 *     shuffles and reports an exhausted budget honestly.
 *   - The seeded generator makes every replay deterministic.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface BogobogoInput {
    values?: number[];
    seed?: number;
    maxShuffles?: number;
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

/** Derive a stable seed from the values so a given input shuffles identically. */
function seedFrom(values: number[]): number {
    let hash = 2166136261 >>> 0;
    for (const value of values) {
        hash = Math.imul(hash ^ (value | 0), 16777619) >>> 0;
    }
    return hash || 1;
}

/** True when A[lo..hi] is nondecreasing. */
function isSortedRange(arr: number[], lo: number, hi: number): boolean {
    for (let i = lo + 1; i <= hi; i += 1) {
        if ((arr[i - 1] as number) > (arr[i] as number)) {
            return false;
        }
    }
    return true;
}

/**
 * The Bogobogosort generator.
 *
 * @param input Either an array of numbers or a configuration object.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task: BogobogoInput = Array.isArray(input)
        ? { values: input as number[] }
        : ((input as BogobogoInput | null) ?? {});
    const arr = Array.isArray(task.values) ? [...task.values] : [4, 1, 3, 2];
    const seed = typeof task.seed === "number" ? task.seed >>> 0 : seedFrom(arr);
    const random = mulberry32(seed || 1);
    const maxShuffles = typeof task.maxShuffles === "number" ? Math.max(0, task.maxShuffles) : 5000;
    const n = arr.length;

    let step = 0;
    let shuffles = 0;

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
        meta: { shuffles, sorted: isSortedRange(arr, 0, n - 1), maxShuffles },
    });

    const rangeStates = (lo: number, hi: number, state: EntityState): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (let i = lo; i <= hi; i += 1) {
            states.set(i, state);
        }
        return states;
    };

    function* bogo(lo: number, hi: number): Generator<VisualFrame, void, unknown> {
        if (lo >= hi) {
            yield frame(
                rangeStates(lo, hi, "sorted"),
                `Base case: A[${lo}..${hi}] holds at most one element.`,
                0,
            );
            return;
        }
        yield frame(
            rangeStates(lo, hi - 1, "active"),
            `Sort the prefix A[${lo}..${hi - 1}] before checking A[${hi}].`,
            0,
        );
        yield* bogo(lo, hi - 1);

        while (!isSortedRange(arr, lo, hi) && shuffles < maxShuffles) {
            yield frame(
                rangeStates(lo, hi, "comparing"),
                `A[${lo}..${hi}] is not sorted; shuffling the block.`,
                1,
            );

            for (let i = hi; i > lo; i -= 1) {
                const j = lo + Math.floor(random() * (i - lo + 1));
                const a = arr[i] as number;
                const b = arr[j] as number;
                arr[i] = b;
                arr[j] = a;
            }
            shuffles += 1;

            yield frame(
                rangeStates(lo, hi, "swapped"),
                `Shuffle ${shuffles} of A[${lo}..${hi}] complete.`,
                2,
            );
            yield frame(
                rangeStates(lo, hi - 1, "active"),
                `Re-sort the prefix A[${lo}..${hi - 1}].`,
                2,
            );
            yield* bogo(lo, hi - 1);

            const ok = isSortedRange(arr, lo, hi);
            yield frame(
                rangeStates(lo, hi, ok ? "sorted" : "comparing"),
                `Checked A[${lo}..${hi}] after the prefix sort: ${ok ? "sorted" : "still out of order"}.`,
                3,
            );
        }

        const ok = isSortedRange(arr, lo, hi);
        yield frame(
            rangeStates(lo, hi, ok ? "sorted" : "idle"),
            ok
                ? `A[${lo}..${hi}] is sorted.`
                : `A[${lo}..${hi}] is not sorted and the shuffle budget is exhausted.`,
            3,
        );
    }

    yield* bogo(0, n - 1);

    const done = isSortedRange(arr, 0, n - 1);
    yield frame(
        new Map<number, EntityState>(arr.map((_, index) => [index, done ? "sorted" : "idle"])),
        done
            ? `Bogobogosort finished after ${shuffles} shuffle(s): the array is sorted.`
            : `Bogobogosort exhausted ${maxShuffles} shuffle(s) without reaching sorted order.`,
        4,
    );
}

/** The Bogobogosort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Sort the first n-1 elements with bogo sort, then look at the last element. If the last element is not the largest, shuffle everything and sort the prefix again. The recursive call turns an already hopeless algorithm into an absurdly expensive one.",
        invariants: [
            "Every shuffle is a permutation, so the multiset of values never changes.",
            "The prefix is sorted whenever the last element is checked.",
            "A block is reported sorted only after a full scan agrees.",
        ],
        correctness:
            "After the prefix is sorted, the block is sorted exactly when the last element is at least the prefix maximum. A uniform shuffle puts the maximum last with probability at least 1/n, so the loop succeeds with probability one. The seeded generator and the shuffle cap make the replay finite and deterministic; an exhausted cap is reported honestly instead of claiming success.",
        complexityRationale:
            "Let T(n) be the expected work. Each failed round re-sorts a prefix of n-1 elements, and a round succeeds with probability at least 1/n, so about n rounds are needed: T(n) = n·T(n-1) + O(n), which solves to O(n·n!) expected time. The worst case is unbounded because unlucky draws can repeat forever. Only the working copy and the recursion stack are stored, O(n) space.",
        uses: [
            "A classroom escalation from bogo sort to something even worse",
            "Showing how recursion multiplies a bad idea",
            "Illustrating almost-sure termination versus guaranteed termination",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2 (sorting folklore)",
            "Wikipedia, Bogosort",
            "Sedgewick and Wayne, Algorithms, Section 2.5 exercises",
        ],
        workedExample:
            "For [4, 1, 3, 2], the prefix [4, 1, 3] is bogo-sorted to [1, 3, 4]. The last element 2 is smaller than 4, so the block shuffles to, say, [4, 2, 1, 3] and the prefix is sorted again. Eventually a shuffle leaves the maximum last, for example [1, 2, 3, 4], and the block is done.",
    },
    id: "bogobogosort",
    name: "Bogobogosort",
    category: "sorting",
    complexity: { time: "O(n · n!) expected", space: "O(n)" },
    defaultInput: { values: [4, 1, 3, 2], seed: 20240607, maxShuffles: 5000 },
    visualType: "array",
    run,
    pseudocode: [
        "bogo(lo, hi): if lo ≥ hi, this block is already sorted; otherwise sort the prefix with bogo(lo, hi - 1)",
        "while A[lo..hi] is not sorted and shuffles remain:",
        "shuffle A[lo..hi] uniformly with the seeded generator, then re-sort the prefix",
        "check A[lo..hi] again",
        "done: return the block (sorted, or the shuffle budget is exhausted)",
    ],
};

export default module;
