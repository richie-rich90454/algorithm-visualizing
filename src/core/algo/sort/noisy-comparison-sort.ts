/**
 * noisy-comparison-sort.ts – Noisy Comparison Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Sometimes a comparison is unreliable: a sensor, a crowd vote, or a
 * randomized test can answer "is a < b?" incorrectly with some probability.
 * The standard defense is repetition. This module sorts with merge sort whose
 * only primitive is a noisy oracle: each comparison is asked an odd number of
 * times and the majority answer is used. With a noiseless oracle the result is
 * exactly sorted; with a small error rate and enough repetitions it is sorted
 * with high probability.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(r · n log n) – r oracle calls per comparison, O(n log n) compares
 *   Space: O(n) auxiliary for the merge buffers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two compared bars are YELLOW (comparing).
 *   - A value moved into the merged range flashes RED (swapped).
 *   - Merged ranges are PINK (highlight) and the final array is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The output is always a permutation of the input.
 *   - With ε = 0 the output is exactly sorted.
 *   - For ε < 1/2, more repetitions make a wrong majority exponentially rare.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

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

/** Small deterministic PRNG so noisy runs are reproducible. */
function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export interface NoisySortOptions {
    epsilon: number;
    repetitions: number;
    seed: number;
}

type NoisyEvent =
    | { kind: "split"; lo: number; hi: number; mid: number }
    | { kind: "merge"; lo: number; hi: number }
    | {
          kind: "compare";
          leftIndex: number;
          rightIndex: number;
          left: number;
          right: number;
          votes: number;
          less: boolean;
      }
    | { kind: "take"; value: number; from: "left" | "right"; to: number };

export interface NoisySortTrace {
    result: number[];
    events: NoisyEvent[];
    comparisons: number;
}

/**
 * Pure reference: merge sort driven by a repeated-majority noisy comparator.
 */
export function noisySortTrace(
    values: number[],
    options: Partial<NoisySortOptions> = {},
): NoisySortTrace {
    let repetitions = Math.max(1, Math.min(21, Math.floor(options.repetitions ?? 9)));
    if (repetitions % 2 === 0) repetitions += 1;
    const epsilon = Math.max(0, Math.min(0.5, options.epsilon ?? 0.05));
    const rng = mulberry32(options.seed ?? 12345);
    const arr = [...values];
    const events: NoisyEvent[] = [];
    let comparisons = 0;

    const noisyLess = (a: number, b: number): { less: boolean; votes: number } => {
        const truth = a < b;
        let votes = 0;
        for (let i = 0; i < repetitions; i += 1) {
            const noisy = rng() < epsilon ? !truth : truth;
            if (noisy) votes += 1;
        }
        return { less: votes * 2 > repetitions, votes };
    };

    const mergeSort = (lo: number, hi: number): void => {
        if (hi - lo <= 1) return;
        const mid = lo + Math.floor((hi - lo) / 2);
        events.push({ kind: "split", lo, hi, mid });
        mergeSort(lo, mid);
        mergeSort(mid, hi);
        events.push({ kind: "merge", lo, hi });

        const left = arr.slice(lo, mid);
        const right = arr.slice(mid, hi);
        let i = 0;
        let j = 0;
        let k = lo;
        while (i < left.length || j < right.length) {
            let takeLeft: boolean;
            if (i >= left.length) {
                takeLeft = false;
            } else if (j >= right.length) {
                takeLeft = true;
            } else {
                const { less, votes } = noisyLess(left[i] as number, right[j] as number);
                comparisons += 1;
                events.push({
                    kind: "compare",
                    leftIndex: lo + i,
                    rightIndex: mid + j,
                    left: left[i] as number,
                    right: right[j] as number,
                    votes,
                    less,
                });
                takeLeft = less;
            }
            const value = takeLeft ? (left[i++] as number) : (right[j++] as number);
            arr[k] = value;
            events.push({ kind: "take", value, from: takeLeft ? "left" : "right", to: k });
            k += 1;
        }
    };

    mergeSort(0, arr.length);
    return { result: arr, events, comparisons };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = Array.isArray(input)
        ? { values: input as number[] }
        : ((input as {
              values?: number[];
              epsilon?: number;
              repetitions?: number;
              seed?: number;
          } | null) ?? {});
    const values = Array.isArray(task.values) ? [...task.values] : [5, 3, 8, 1, 9, 2, 7, 4];
    let repetitions = Math.max(1, Math.min(21, Math.floor(task.repetitions ?? 9)));
    if (repetitions % 2 === 0) repetitions += 1;
    const epsilon = Math.max(0, Math.min(0.5, task.epsilon ?? 0.05));
    const seed = task.seed ?? 12345;
    const trace = noisySortTrace(values, { epsilon, repetitions, seed });
    const arr = [...values];
    let step = 0;

    const emit = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(arr, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: { comparisons: trace.comparisons, epsilon, repetitions, ...extra },
        };
        step += 1;
        return frame;
    };

    yield emit(new Map(), "Start: merge sort with a noisy comparison oracle.", 0);
    yield emit(
        new Map(),
        `Each comparison asks the oracle ${repetitions} time(s); each answer flips with probability ${epsilon}.`,
        1,
    );

    const merged = new Map<number, EntityState>();
    for (const event of trace.events) {
        if (event.kind === "split") {
            const states = new Map<number, EntityState>();
            for (let i = event.lo; i < event.hi; i += 1) states.set(i, "highlight");
            yield emit(states, `Split [${event.lo}..${event.hi}) at ${event.mid}.`, 2, event);
        } else if (event.kind === "merge") {
            yield emit(
                new Map(merged),
                `Merge the sorted halves of [${event.lo}..${event.hi}).`,
                3,
                event,
            );
        } else if (event.kind === "compare") {
            yield emit(
                new Map<number, EntityState>([
                    [event.leftIndex, "comparing"],
                    [event.rightIndex, "comparing"],
                ]),
                `Oracle: ${event.votes}/${repetitions} answers keep ${event.less ? event.left : event.right} first.`,
                4,
                { left: event.left, right: event.right, votes: event.votes },
            );
        } else {
            arr[event.to] = event.value;
            merged.set(event.to, "highlight");
            yield emit(
                new Map([[event.to, "swapped"]]),
                `Place ${event.value} at index ${event.to}.`,
                5,
                { to: event.to },
            );
        }
    }

    yield emit(
        new Map(arr.map((_, index) => [index, "sorted" as EntityState])),
        `Merged result [${arr.join(", ")}] after ${trace.comparisons} oracle comparison(s).`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "noisy-comparison-sort",
    name: "Noisy Comparison Sort",
    category: "sorting",
    complexity: { time: "O(r n log n)", space: "O(n)" },
    defaultInput: { values: [5, 3, 8, 1, 9, 2, 7, 4], epsilon: 0.05, repetitions: 9, seed: 12345 },
    visualType: "array",
    run,
    pseudocode: [
        "start: A, noise rate ε, and r = 2m+1 oracle calls per comparison",
        "noisyLess(a, b): ask the oracle r times, flip each answer with probability ε, return the majority",
        "mergeSort(lo, hi): split the range at mid when it has more than one element",
        "merge the sorted halves by repeatedly comparing their front elements",
        "for each comparison, tally r noisy answers and take the majority",
        "append the chosen front element to the merged range",
        "done: A is sorted with high probability (exactly when ε = 0)",
    ],
    education: {
        intuition:
            "A single unreliable comparison can send merge sort down the wrong branch, but a wrong answer is only likely when the two values are close. Asking several times and taking the majority drives the error probability down exponentially in the number of repetitions.",
        invariants: [
            "Every merge writes a permutation of its two input halves.",
            "The output is always a permutation of the input, noisy or not.",
            "With ε = 0 every majority equals the true comparison.",
        ],
        correctness:
            "With a perfect oracle merge sort is correct by the usual merge invariant. With noise, each comparison is correct with probability at least 1 - δ where δ decays exponentially in r by a Chernoff bound. A union bound over the O(n log n) comparisons then bounds the chance that any decision is wrong, which gives high-probability correctness.",
        complexityRationale:
            "Merge sort performs O(n log n) comparisons and each spends r oracle calls, so the oracle cost is O(r n log n). The merge buffers total O(n) space.",
        uses: [
            "Sorting data from unreliable sensors or annotators",
            "Reasoning about randomized comparison models",
            "Teaching error reduction by repetition",
        ],
        references: [
            "Feige, Raghavan, Peleg, and Upfal, Computing with Noisy Information, SIAM Journal on Computing, 1994",
            "Braverman and Mossel, Noisy Sorting Without Resampling, SODA 2008",
        ],
        workedExample:
            "For [5, 3] with r = 9 and ε = 0.05, if 7 answers say 3 < 5 the majority keeps 3 first. Repeating over every merge produces [1, 2, 3, 4, 5, 7, 8, 9] with overwhelming probability.",
    },
};

export default module;
