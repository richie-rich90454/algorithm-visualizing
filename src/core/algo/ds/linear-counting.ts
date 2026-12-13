/**
 * linear-counting.ts – Linear Counting Distinct-Count Estimator
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Linear counting estimates the number of distinct items in a stream with a
 * bitmap of m counters. Each item is hashed to one counter and that counter is
 * set to one. If V counters remain zero after processing, the estimate is
 *
 *     n̂ = -m ln(V / m)
 *
 * which inverts the expected fraction of empty counters, e^{-n/m}, when the
 * hash behaves like a uniform random function. Unlike register-based sketches,
 * linear counting stores one bit per counter and stays accurate while the
 * bitmap is far from full.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) per item, O(m) to count empty counters
 *   Space: O(m) bits
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the m counters as cells labeled 0 or 1.
 *   - The counter just hashed is YELLOW (comparing); a counter that flips to
 *     one is BLUE (active); occupied counters are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Duplicate items are idempotent: setting an occupied counter changes
 *     nothing.
 *   - The estimator is unbiased only asymptotically; it is exact in the limit
 *     of a perfect hash.
 *   - Accuracy degrades as the bitmap fills, which is why scalable variants
 *     chain several bitmaps.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function fnv1a(text: string): number {
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash >>> 0;
}

function estimator(zeros: number, bits: number): number {
    if (zeros <= 0) {
        return bits;
    }
    return -bits * Math.log(zeros / bits);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            items?: string[];
            bits?: number;
        } | null) ?? {};
    const items = task.items ?? ["alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta", "theta", "iota", "kappa", "lambda", "mu"];
    const bits = Math.max(2, Math.floor(task.bits ?? 32));
    const bitmap = new Uint8Array(bits);
    const seen = new Set<string>();
    let step = 0;

    const zeros = (): number => bitmap.reduce((count, value) => count + (value === 0 ? 1 : 0), 0);

    const frame = (
        line: number,
        description: string,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: Array.from(bitmap, (value, index): VisualEntity => ({
            id: `bit-${index}`,
            type: "cell",
            label: String(value),
            value,
            state: states.get(index) ?? (value === 1 ? "sorted" : "unvisited"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index },
        })),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            bits,
            distinct: seen.size,
            ones: bits - zeros(),
            zeros: zeros(),
            estimate: Number(estimator(zeros(), bits).toFixed(3)),
            ...extra,
        },
    });

    yield frame(0, `Allocated ${bits} counters, all zero.`);

    for (const item of items) {
        const index = fnv1a(item) % bits;
        yield frame(1, `Hashed "${item}" to counter ${index}.`, new Map([[index, "comparing"]]));
        const wasEmpty = bitmap[index] === 0;
        bitmap[index] = 1;
        seen.add(item);
        yield frame(
            2,
            wasEmpty
                ? `Counter ${index} flipped from 0 to 1.`
                : `Counter ${index} was already set – a duplicate or collision changes nothing.`,
            new Map([[index, wasEmpty ? "active" : "comparing"]]),
        );
    }

    const empty = zeros();
    yield frame(3, `Counted V = ${empty} empty counters out of ${bits}.`, new Map(), { V: empty });
    const estimate = estimator(empty, bits);
    yield frame(4, `Estimated n = -${bits} ln(${empty}/${bits}) ≈ ${estimate.toFixed(3)}.`, new Map(), {
        estimateExact: estimate,
    });
    yield frame(5, `Done: ${seen.size} distinct items, estimated at ${estimate.toFixed(3)}.`, new Map(), {
        exact: seen.size,
    });
}

const module: AlgorithmModule = {
    id: "linear-counting",
    name: "Linear Counting",
    category: "data-structures",
    complexity: { time: "O(1) per item, O(m) to estimate", space: "O(m) bits" },
    defaultInput: {
        items: ["alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta", "theta", "iota", "kappa", "lambda", "mu"],
        bits: 32,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "allocate m counters initialized to zero",
        "for each item, hash it to an index in [0, m)",
        "set the counter at that index to one",
        "count V, the number of counters still zero",
        "estimate n as -m ln(V/m)",
        "done: return the estimate",
    ],
    education: {
        intuition:
            "If n distinct items are spread uniformly over m counters, the expected fraction of empty counters is e^{-n/m}. Counting the empty counters and inverting that relation recovers an estimate of n. The method needs only one bit per counter and is very accurate while most counters are still empty.",
        invariants: [
            "A counter is one exactly when some processed item hashed to it.",
            "V decreases by one only when a previously empty counter is hit.",
            "The estimate depends only on m and V, not on the order of the items.",
        ],
        correctness:
            "For a uniform hash, each item independently misses a given counter with probability 1 - 1/m, so the expected number of empty counters is m(1 - 1/m)^n ≈ m e^{-n/m}. Solving V = m e^{-n/m} for n gives the estimator. Duplicate items set counters that are already set, so they do not disturb the bitmap and the estimate is unchanged.",
        complexityRationale:
            "Hashing an item is constant time, setting a bit is constant time, and counting the zeros scans m counters once. The bitmap stores m bits, the smallest possible footprint for this estimator.",
        uses: [
            "Distinct-count queries in databases and network telemetry",
            "Building block of adaptive cardinality sketches",
            "Estimating unique visitors or distinct keys in a stream",
        ],
        references: [
            "Whang, Vander-Zanden, and Taylor, A Linear-Time Probabilistic Counting Algorithm for Database Applications, ACM TODS 1990",
            "Flajolet, Fusy, Gandouet, and Meunier, HyperLogLog: The Analysis of a Near-Optimal Cardinality Estimation Algorithm, 2007",
        ],
        workedExample:
            "With m = 32 counters and 12 distinct items, about 22 counters stay empty. The estimate is -32 ln(22/32) ≈ 11.96, within two percent of the true count 12. Inserting the same 12 items again leaves the bitmap unchanged, so the estimate stays 11.96.",
    },
};

export default module;
