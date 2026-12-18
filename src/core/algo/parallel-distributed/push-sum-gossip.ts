/**
 * push-sum-gossip.ts - Push-Sum Gossip Averaging
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Push-sum computes the average of values spread across a network without a
 * leader. Every node keeps a pair (weight, sum), starting at (1, value). In a
 * round each node halves its pair, keeps one half, and sends the other half to
 * a neighbor. The total weight and total sum are conserved, so the ratio
 * sum over weight at any node converges to the global average even when the
 * values are wildly unbalanced.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds * edges) for the deterministic schedule
 *   Space: O(nodes) for the per-node pairs
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per node shows its current estimate, the ratio sum over weight.
 *   - A node that just exchanged halves is yellow; the final estimates are green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Build one bar per node from the current estimates. */
function makeBars(
    estimates: number[],
    weights: number[],
    sums: number[],
    active: number,
    state: EntityState,
): VisualEntity[] {
    return estimates.map((estimate, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: estimate.toFixed(4),
        value: estimate,
        state: index === active ? "comparing" : state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, weight: weights[index] ?? 0, sum: sums[index] ?? 0 },
    }));
}

/** The push-sum generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { values?: number[]; rounds?: number } | null) ?? {};
    const initial =
        Array.isArray(task.values) && task.values.length > 0
            ? task.values.map((v) => Number(v) || 0)
            : [10, 20, 30, 40];
    const n = initial.length;
    const rounds = Math.max(1, Math.min(40, Math.floor(Number(task.rounds ?? 10)) || 10));

    let weights = new Array<number>(n).fill(1);
    let sums = [...initial];
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    const totalSum = sums.reduce((a, b) => a + b, 0);
    const average = totalSum / totalWeight;
    const estimates = sums.map((s, i) => s / (weights[i] ?? 1));
    const error = Math.max(...estimates.map((e) => Math.abs(e - average)));

    const base = { nodes: n, totalWeight, totalSum, average };
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(estimates, weights, sums, -1, "idle"),
        edges: [],
        description: `Each of ${n} nodes starts with weight 1 and one value: [${initial.join(", ")}].`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            ...base,
            round: 0,
            estimates: [...estimates],
            weights: [...weights],
            sums: [...sums],
            error,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(estimates, weights, sums, -1, "idle"),
        edges: [],
        description: `Invariant: total sum ${totalSum} over total weight ${totalWeight} gives average ${average}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: {
            ...base,
            round: 0,
            estimates: [...estimates],
            weights: [...weights],
            sums: [...sums],
            error,
        },
    };
    step += 1;

    for (let round = 1; round <= rounds; round += 1) {
        const halfWeights = weights.map((w) => w / 2);
        const halfSums = sums.map((s) => s / 2);
        yield {
            stepNumber: step,
            entities: makeBars(estimates, weights, sums, -1, "comparing"),
            description: `Round ${round}: every node splits its pair into two equal halves.`,
            codeLineNumber: 2,
            layout: "array",
            edges: [],
            meta: {
                ...base,
                round: round - 1,
                estimates: [...estimates],
                weights: [...weights],
                sums: [...sums],
                error,
            },
        };
        step += 1;

        const nextWeights = weights.map((w) => w / 2);
        const nextSums = sums.map((s) => s / 2);
        for (let i = 0; i < n; i += 1) {
            const target = (i + 1) % n;
            nextWeights[target] = (nextWeights[target] ?? 0) + (halfWeights[i] ?? 0);
            nextSums[target] = (nextSums[target] ?? 0) + (halfSums[i] ?? 0);
        }
        yield {
            stepNumber: step,
            entities: makeBars(estimates, weights, sums, round % n, "comparing"),
            description: `Round ${round}: each node sends one half to its clockwise neighbor and keeps the other.`,
            codeLineNumber: 3,
            layout: "array",
            edges: [],
            meta: {
                ...base,
                round: round - 1,
                estimates: [...estimates],
                weights: [...weights],
                sums: [...sums],
                error,
            },
        };
        step += 1;

        weights = nextWeights;
        sums = nextSums;
        yield {
            stepNumber: step,
            entities: makeBars(estimates, weights, sums, -1, "comparing"),
            description: `Round ${round}: every node adds the halves it received to its own pair.`,
            codeLineNumber: 4,
            layout: "array",
            edges: [],
            meta: {
                ...base,
                round,
                estimates: [...estimates],
                weights: [...weights],
                sums: [...sums],
                error,
            },
        };
        step += 1;

        for (let i = 0; i < n; i += 1) {
            estimates[i] = (sums[i] ?? 0) / ((weights[i] ?? 1) || 1);
        }
        const roundError = Math.max(...estimates.map((e) => Math.abs(e - average)));
        yield {
            stepNumber: step,
            entities: makeBars(estimates, weights, sums, -1, "comparing"),
            description: `Round ${round}: estimates [${estimates.map((e) => e.toFixed(3)).join(", ")}], max error ${roundError.toExponential(2)}.`,
            codeLineNumber: 5,
            layout: "array",
            edges: [],
            meta: {
                ...base,
                round,
                estimates: [...estimates],
                weights: [...weights],
                sums: [...sums],
                error: roundError,
            },
        };
        step += 1;
    }

    const finalError = Math.max(...estimates.map((e) => Math.abs(e - average)));
    yield {
        stepNumber: step,
        entities: makeBars(estimates, weights, sums, -1, "sorted"),
        edges: [],
        description: `Round budget exhausted with max error ${finalError.toExponential(2)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: {
            ...base,
            round: rounds,
            estimates: [...estimates],
            weights: [...weights],
            sums: [...sums],
            error: finalError,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(estimates, weights, sums, -1, "sorted"),
        edges: [],
        description: `Done: every node's estimate approaches the true average ${average}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: {
            ...base,
            round: rounds,
            estimates: [...estimates],
            weights: [...weights],
            sums: [...sums],
            error: finalError,
            done: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Averaging without a leader is tricky because a node with a large value could dominate. Push-sum fixes this by sending weight alongside the value. Every message carries both, so a node that has received many messages also carries a matching amount of weight. Dividing its accumulated value by its accumulated weight gives an unbiased estimate, and because the totals never change, the estimate drifts toward the global average.",
        invariants: [
            "The total weight across all nodes stays equal to the number of nodes.",
            "The total sum across all nodes stays equal to the sum of the initial values.",
            "Every node's estimate is its sum divided by its weight.",
        ],
        correctness:
            "Each round applies the same doubly stochastic transfer matrix to both the weight vector and the sum vector: a node keeps half and gives half to one neighbor. The all-ones vector is a fixed point of the weight update, so total weight is conserved, and the sum update is linear with the same matrix, so total sum is conserved as well. On a connected circulation the matrix is primitive and its only eigenvalue of magnitude one is the uniform one, so both vectors converge to multiples of the all-ones vector. Their ratio therefore converges to total sum over total weight, the exact average.",
        complexityRationale:
            "Each round touches every node and sends one message along each of the n scheduled edges, so a round costs O(n) and all rounds cost O(rounds times n). Storing the two vectors per node uses O(n) space.",
        uses: [
            "Decentralized averaging in sensor and peer-to-peer networks",
            "Aggregating model updates without a parameter server",
            "Teaching conservation laws in distributed computation",
        ],
        references: [
            "Kempe, Dobra, and Gehrke, Gossip-Based Computation of Aggregate Information, FOCS 2003",
            "Boyd, Ghosh, Prabhakar, and Shah, Randomized Gossip Algorithms, IEEE Transactions on Information Theory, 2006",
        ],
        workedExample:
            "With values [10, 20, 30, 40] the average is 25. After one round on a four-node ring each node holds half its own pair plus half of its predecessor's pair. The weights stay equal in total but the estimates move toward one another, and after enough rounds every estimate sits near 25 even though no node ever saw all four values.",
    },
    id: "push-sum-gossip",
    name: "Push-Sum Gossip Averaging",
    category: "parallel-distributed",
    complexity: { time: "O(rounds * nodes)", space: "O(nodes)" },
    defaultInput: { values: [10, 20, 30, 40], rounds: 10 },
    visualType: "array",
    run,
    pseudocode: [
        "give every node weight one and its initial value",
        "record the invariant total sum and total weight",
        "in each round, every node splits its pair in half",
        "send one half to its neighbor and keep the other half",
        "add every received half to the local pair",
        "estimate the average as local sum divided by local weight",
        "repeat until the estimates agree or the round budget ends",
        "done: every estimate approaches the true average",
    ],
};

export default module;
