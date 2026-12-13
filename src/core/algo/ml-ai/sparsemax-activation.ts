/**
 * sparsemax-activation.ts - Sparsemax Sparse Probability Output
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Softmax never returns an exact zero, so every class keeps a little
 * probability mass. Sparsemax instead projects the logits onto the probability
 * simplex: it returns the closest point whose entries are nonnegative and sum
 * to one. Geometrically that is an Euclidean projection, computed by finding a
 * threshold tau such that max(0, z_i - tau) sums to one. Coordinates below
 * tau become exactly zero, which yields a sparse, interpretable distribution
 * used in attention and in multi-class output layers.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) for n logits (the sort dominates)
 *   Space: O(n) for the sorted copy and the output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per coordinate shows the logit before the threshold and the
 *     output probability after it.
 *   - The scan that accepts ranks is highlighted; the support is colored.
 *   - meta records the running prefix sum, the accepted rank k, and tau.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SparseMaxInput {
    logits?: number[];
}

interface BarEntry {
    index: number;
    logit: number;
    prob: number;
    rank: number;
    state: EntityState;
}

/** Build bars from an explicit display list. */
function makeBars(entries: BarEntry[], showProbability: boolean): VisualEntity[] {
    return entries.map((entry) => ({
        id: `coord-${entry.index}`,
        type: "bar" as const,
        label: `z${entry.index}=${entry.logit.toFixed(2)} p=${entry.prob.toFixed(3)}`,
        value: showProbability ? entry.prob : entry.logit,
        state: entry.state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: {
            index: entry.index,
            logit: entry.logit,
            prob: entry.prob,
            rank: entry.rank,
            support: entry.prob > 0,
        },
    }));
}

/** Sparsemax generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SparseMaxInput | null) ?? {};
    const logits = Array.isArray(task.logits)
        ? task.logits.filter((value): value is number => typeof value === "number" && Number.isFinite(value))
        : [2.5, -0.5, 1.2, 0.3, -1.4, 0.8, 1.1];
    const n = logits.length;

    const entries: BarEntry[] = logits.map((logit, index) => ({
        index,
        logit,
        prob: 0,
        rank: index + 1,
        state: "idle",
    }));
    const byRank = (rank: number): BarEntry[] =>
        [...entries]
            .sort((a, b) => b.logit - a.logit || a.index - b.index)
            .map((entry, position) => ({ ...entry, rank: position + 1, state: position < rank ? "visited" : "idle" }));

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(entries, false),
        edges: [],
        description: `Read ${n} logits; the output must lie on the probability simplex.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, logits: [...logits] },
    };
    step += 1;

    const sorted = [...entries].sort((a, b) => b.logit - a.logit || a.index - b.index);
    yield {
        stepNumber: step,
        entities: makeBars(byRank(0), false),
        edges: [],
        description: `Sorted descending: ${sorted.map((entry) => entry.logit.toFixed(2)).join(" >= ")}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { sortedLogits: sorted.map((entry) => entry.logit) },
    };
    step += 1;

    const prefix: number[] = [];
    let running = 0;
    for (const entry of sorted) {
        running += entry.logit;
        prefix.push(running);
    }
    yield {
        stepNumber: step,
        entities: makeBars(byRank(0), false),
        edges: [],
        description: `Prefix sums: ${prefix.map((value) => value.toFixed(3)).join(", ")}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { prefix: [...prefix] },
    };
    step += 1;

    let k = 0;
    let tau = 0;
    for (let j = 1; j <= n; j += 1) {
        const zj = sorted[j - 1]?.logit ?? 0;
        const cumsum = prefix[j - 1] ?? 0;
        const candidate = (cumsum - 1) / j;
        const accepted = zj > candidate;
        if (accepted) {
            k = j;
            tau = candidate;
        }
        yield {
            stepNumber: step,
            entities: makeBars(byRank(j), false),
            edges: [],
            description: `Rank ${j}: z = ${zj.toFixed(3)} against (${cumsum.toFixed(3)} - 1) / ${j} = ${candidate.toFixed(3)}; ${accepted ? "accepted" : "rejected"}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { j, zj, cumsum, candidate, accepted, k },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(byRank(k), false),
        edges: [],
        description: `Largest accepted rank is k = ${k}, so tau = ${tau.toFixed(6)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { k, tau },
    };
    step += 1;

    for (let index = 0; index < n; index += 1) {
        const entry = entries[index];
        if (entry) {
            entry.prob = Math.max(0, entry.logit - tau);
            entry.state = entry.prob > 0 ? "sorted" : "idle";
        }
        yield {
            stepNumber: step,
            entities: makeBars(entries, true),
            edges: [],
            description: `Coordinate ${index}: max(0, ${(entries[index]?.logit ?? 0).toFixed(3)} - ${tau.toFixed(3)}) = ${(entries[index]?.prob ?? 0).toFixed(6)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { index, prob: entries[index]?.prob ?? 0 },
        };
        step += 1;
    }

    const total = entries.reduce((sum, entry) => sum + entry.prob, 0);
    yield {
        stepNumber: step,
        entities: makeBars(entries, true),
        edges: [],
        description: `Done: support of size ${entries.filter((entry) => entry.prob > 0).length}, probabilities sum to ${total.toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { k, tau, probs: entries.map((entry) => entry.prob), total },
    };
}

/** Sparsemax module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Softmax spreads mass over every class, however unlikely. Sparsemax asks a geometric question instead: which point on the probability simplex is closest to the logits? When one logit is far ahead, the closest simplex point simply puts all mass there and gives the others exactly zero. The threshold view makes it easy: subtract a constant from every logit and clip at zero until the results sum to one.",
        invariants: [
            "Every output is nonnegative and the outputs sum to one.",
            "For any positive output, logit minus output equals the same threshold tau.",
            "Any coordinate at zero has its logit at or below tau.",
        ],
        correctness:
            "The Euclidean projection onto the simplex is characterized by the KKT conditions: p_i = max(0, z_i - tau) for a single multiplier tau, with the sum of p equal to one. The accepted rank k is the largest index where the k-th sorted logit exceeds the threshold implied by the first k values, so the prefix it defines contains exactly the coordinates that stay positive. Setting tau from that prefix satisfies all the conditions, which is what the final frame verifies numerically.",
        complexityRationale:
            "Sorting the logits to find the threshold costs O(n log n); the prefix scan and the final clipping are linear. The sorted copy and the output vector are the only arrays, O(n).",
        uses: [
            "Sparse attention weights that switch off irrelevant tokens",
            "Interpretable multi-class heads that can abstain from a class",
            "Structured prediction where exactly-on-zero outputs are meaningful",
        ],
        references: [
            "Martins and Astudillo, From Softmax to Sparsemax: A Sparse Model of Attention and Multi-Label Classification, ICML 2016",
            "Held, Wolfe, and Crowder, Validation of Subgradient Optimization, Mathematical Programming 1974",
        ],
        workedExample:
            "For logits [2, 1, 0] the sorted logits are 2, 1, 0 with prefix sums 2, 3, 3. Rank 1 accepts tau = 1, rank 2 tests 1 > 1 and fails, so k = 1 and tau = 1. The output is [1, 0, 0]: the simplex point closest to the original logits.",
    },
    id: "sparsemax-activation",
    name: "Sparsemax Activation",
    category: "ml-ai",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { logits: [2.5, -0.5, 1.2, 0.3, -1.4, 0.8, 1.1] },
    visualType: "array",
    run,
    pseudocode: [
        "read the logits z and let n be their count",
        "sort the logits in descending order",
        "build the prefix sums of the sorted logits",
        "find the largest rank k with 1 + k z_(k) greater than prefix sum k",
        "set the threshold tau = (prefix sum k - 1) / k",
        "set each output p_i = max(0, z_i - tau)",
        "done: report the sparse distribution and its support",
    ],
};

export default module;
