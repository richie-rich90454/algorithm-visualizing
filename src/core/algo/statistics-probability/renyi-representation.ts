/**
 * renyi-representation.ts - Renyi Representation of Exponential Order Statistics
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Sort n independent exponential samples and look at the gaps between them.
 * Renyi's representation says the gap after the k-th order statistic, scaled
 * by the number of observations still to the right, is again a fresh standard
 * exponential. The scaled gaps are therefore independent and identically
 * distributed, which turns awkward order-statistic questions into ordinary
 * sums of exponentials.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) for sorting n samples
 *   Space: O(n) for the samples and the gaps
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the raw samples, then the sorted order statistics.
 *   - Each gap and its scaled version are appended as the sweep proceeds.
 *   - Meta carries the spacings, normalized spacings, and their mean.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
function mulberry32(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function makeBars(values: number[], active: number): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `k${index + 1}=${value.toFixed(4)}`,
        value,
        state: (index === active ? "highlight" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** The Renyi representation generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; seed?: number } | null) ?? {};
    const n = Math.max(1, Math.min(20, typeof task.n === "number" ? Math.floor(task.n) : 8));
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 17;
    const random = mulberry32(seed);

    const samples: number[] = [];
    for (let i = 0; i < n; i += 1) {
        samples.push(-Math.log(1 - random()));
    }

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(samples, -1),
        edges: [],
        description: `Drew ${n} standard exponential samples using seed ${seed}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { phase: "draw", n, seed, samples: samples.map((v) => Number(v.toFixed(6))) },
    };
    step += 1;

    const orderStatistics = [...samples].sort((a, b) => a - b);
    yield {
        stepNumber: step,
        entities: makeBars(orderStatistics, -1),
        edges: [],
        description: `Sorted the samples into order statistics X(1) through X(${n}).`,
        codeLineNumber: 1,
        layout: "array",
        meta: { phase: "sort", n, orderStatistics: orderStatistics.map((v) => Number(v.toFixed(6))) },
    };
    step += 1;

    const spacings: number[] = [];
    const normalized: number[] = [];
    for (let i = 0; i < n; i += 1) {
        const previous = i === 0 ? 0 : (orderStatistics[i - 1] ?? 0);
        const spacing = (orderStatistics[i] ?? 0) - previous;
        spacings.push(spacing);
        yield {
            stepNumber: step,
            entities: makeBars(spacings, i),
            edges: [],
            description: `Gap ${i + 1}: X(${i + 1}) - X(${i}) = ${spacing.toFixed(5)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { phase: "spacing", n, k: i + 1, spacing, spacings: spacings.map((v) => Number(v.toFixed(6))) },
        };
        step += 1;

        const scaled = (n - i) * spacing;
        normalized.push(scaled);
        yield {
            stepNumber: step,
            entities: makeBars(normalized, i),
            edges: [],
            description: `Scaled gap ${i + 1} by the ${n - i} remaining observations: R(${i + 1}) = ${scaled.toFixed(5)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: {
                phase: "normalize",
                n,
                k: i + 1,
                remaining: n - i,
                normalizedSpacing: scaled,
                normalized: normalized.map((v) => Number(v.toFixed(6))),
            },
        };
        step += 1;
    }

    const mean = normalized.reduce((sum, value) => sum + value, 0) / n;
    yield {
        stepNumber: step,
        entities: makeBars(normalized, -1),
        edges: [],
        description: `Recorded all ${n} normalized spacings; their mean is ${mean.toFixed(4)}, close to the exponential mean of one.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { phase: "record", n, normalized: normalized.map((v) => Number(v.toFixed(6))), mean: Number(mean.toFixed(6)) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(normalized, -1),
        edges: [],
        description: `Finished: the normalized spacings sum to ${normalized.reduce((sum, value) => sum + value, 0).toFixed(5)}, the same as the sum of the raw samples.`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            phase: "done",
            n,
            seed,
            orderStatistics: orderStatistics.map((v) => Number(v.toFixed(6))),
            spacings: spacings.map((v) => Number(v.toFixed(6))),
            normalized: normalized.map((v) => Number(v.toFixed(6))),
            mean: Number(mean.toFixed(6)),
        },
    };
}

/** The Renyi representation module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine n exponential waiting times laid out on a line and then sorted. The gaps between consecutive points are not independent in the original sample, but the exponential's memoryless property rescues us: once k points have passed, the remaining waiting time to the next point behaves like a fresh exponential with rate equal to the number of points still waiting. Multiplying each gap by that remaining count removes the rate, leaving n independent standard exponentials.",
        invariants: [
            "Order statistics are nondecreasing and contain exactly the sorted samples.",
            "Every spacing is nonnegative because order statistics are sorted.",
            "The normalized spacings sum to the sum of the raw samples by telescoping.",
        ],
        correctness:
            "Condition on the first k order statistics. By memorylessness the residual waiting time to the next point is exponential with rate n - k, so the spacing X_(k+1) - X_(k) is exponential with that rate and independent of the past. Scaling by n - k standardizes it to rate one. Induction over k gives that all normalized spacings are independent standard exponentials, and telescoping shows their sum equals the sum of the original samples.",
        complexityRationale:
            "Generating n samples and sorting them dominates at O(n log n); computing the gaps is a single linear pass. Storing the samples and the two gap arrays needs O(n) space.",
        uses: [
            "Simulating order statistics without sorting a fresh sample",
            "Deriving the distribution of the maximum of exponentials",
            "Testing exponentiality through the normalized spacings",
        ],
        references: [
            "A. Renyi, On the Theory of Order Statistics, Acta Mathematica Academiae Scientiarum Hungaricae, 1953",
            "H. A. David and H. N. Nagaraja, Order Statistics, 2003",
        ],
        workedExample:
            "With n = 2 and sorted values 0.5 and 2.0, the spacings are 0.5 and 1.5. The remaining counts are 2 and 1, so the normalized spacings are 1.0 and 1.5. Their sum 2.5 equals the sum of the samples, and both should look like draws from a standard exponential.",
    },
    id: "renyi-representation",
    name: "Renyi Representation",
    category: "statistics-probability",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { n: 8, seed: 17 },
    visualType: "array",
    run,
    pseudocode: [
        "draw n independent exponential samples",
        "sort them into order statistics X(1) <= ... <= X(n)",
        "for k from 1 to n compute the spacing D(k) = X(k) - X(k-1)",
        "scale by the remaining count R(k) = (n - k + 1) D(k)",
        "record R(k); the Renyi representation says they are again exponential",
        "done: report the normalized spacings and their mean",
    ],
};

export default module;
