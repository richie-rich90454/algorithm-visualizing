/**
 * tribonacci-numbers.ts – Tribonacci Sequence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Tribonacci sequence generalizes Fibonacci by summing the last three
 * terms instead of the last two: T(n) = T(n-1) + T(n-2) + T(n-3), with seeds
 * T(0) = 0, T(1) = 1, T(2) = 1. Its ratio of consecutive terms approaches the
 * real root of x³ = x² + x + 1, about 1.8393.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – one addition per new term
 *   Space: O(n) to keep the sequence (O(1) for the window alone)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each term is a bar whose label is its value.
 *   - The three terms being summed are YELLOW (comparing).
 *   - The newly appended term is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The three-term window is all the state the recurrence needs.
 *   - Values grow exponentially with n.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** The default index. */
const DEFAULT_N = 12;

/**
 * Build the term bars.
 *
 * @param sequence The terms produced so far.
 * @param states Optional index → state overrides.
 * @returns Bar entities.
 */
function makeBars(
    sequence: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return sequence.map((value, index) => ({
        id: `term-${index}`,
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
 * The Tribonacci generator.
 *
 * @param input `{ n }` – the last index to compute.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const n =
        typeof task.n === "number" && task.n >= 0 ? Math.min(60, Math.floor(task.n)) : DEFAULT_N;

    const sequence = [0];
    if (n >= 1) sequence.push(1);
    if (n >= 2) sequence.push(1);

    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(sequence),
        edges: [],
        description: `Seed the sequence with T(0) = 0, T(1) = 1, T(2) = 1.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, length: sequence.length },
    };
    step += 1;

    for (let i = 3; i <= n; i += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(sequence),
            edges: [],
            description: `Compute T(${i}) from the previous three terms.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { i },
        };
        step += 1;

        const sum = (sequence[i - 1] ?? 0) + (sequence[i - 2] ?? 0) + (sequence[i - 3] ?? 0);
        const window = new Map<number, EntityState>([
            [i - 3, "comparing"],
            [i - 2, "comparing"],
            [i - 1, "comparing"],
        ]);

        yield {
            stepNumber: step,
            entities: makeBars(sequence, window),
            edges: [],
            description: `T(${i - 3}) + T(${i - 2}) + T(${i - 1}) = ${sequence[i - 3]} + ${sequence[i - 2]} + ${sequence[i - 1]} = ${sum}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { i, sum },
        };
        step += 1;

        sequence.push(sum);

        yield {
            stepNumber: step,
            entities: makeBars(sequence, new Map<number, EntityState>([[i, "sorted"]])),
            edges: [],
            description: `Append T(${i}) = ${sum}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { i, value: sum },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(
                sequence,
                new Map<number, EntityState>([
                    [i - 2, "comparing"],
                    [i - 1, "comparing"],
                    [i, "comparing"],
                ]),
            ),
            edges: [],
            description: `Slide the window to T(${i - 2}), T(${i - 1}), T(${i}).`,
            codeLineNumber: 4,
            layout: "array",
            meta: { i },
        };
        step += 1;
    }

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < sequence.length; i += 1) finalStates.set(i, "sorted");

    yield {
        stepNumber: step,
        entities: makeBars(sequence, finalStates),
        edges: [],
        description: `Done: T(${n}) = ${sequence[n] ?? 0} after ${sequence.length} terms.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { n, sequence },
    };
}

/** The Tribonacci module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Keep the last three terms in a sliding window. Each new term is their sum, after which the oldest term leaves the window. Three numbers are all the recurrence ever needs.",
        invariants: [
            "After appending T(i), the sequence holds T(0) through T(i) in order.",
            "Every term from index 3 on equals the sum of the three terms before it.",
        ],
        correctness:
            "The seeds match the definition. The loop computes the next term as the sum of the three preceding terms, which is exactly the recurrence, then appends it. By induction the array equals the Tribonacci sequence up to the requested index.",
        complexityRationale:
            "One addition and one append are done per index, so the time is linear in n. Keeping every term costs O(n) space, while the window itself is constant size.",
        uses: [
            "Teaching linear recurrences and sliding windows",
            "Modeling growth with a three-term memory",
            "Benchmarking matrix-exponentiation speedups",
        ],
        references: [
            "OEIS A000073, Tribonacci numbers",
            "Koshy, Fibonacci and Lucas Numbers with Applications",
        ],
        workedExample:
            "The seeds are 0, 1, 1. Then T(3) = 0 + 1 + 1 = 2, T(4) = 1 + 1 + 2 = 4, and T(5) = 1 + 2 + 4 = 7, giving 0, 1, 1, 2, 4, 7, 13, ...",
    },
    id: "tribonacci-numbers",
    name: "Tribonacci Numbers",
    category: "math",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { n: DEFAULT_N },
    visualType: "array",
    run,
    pseudocode: [
        "start with T(0) = 0, T(1) = 1, T(2) = 1",
        "for each next index i up to n",
        "sum the three previous terms",
        "append the sum as T(i)",
        "slide the three-term window forward",
        "done: report the Tribonacci sequence",
    ],
};

export default module;
