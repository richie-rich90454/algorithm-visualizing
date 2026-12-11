/**
 * blahut-arimoto-channel-capacity.ts - Channel Capacity by Blahut-Arimoto
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For a discrete memoryless channel given by its transition matrix
 * W[x][y] = P(y | x), the capacity is C = max over input laws p of I(X;Y).
 * Blahut-Arimoto alternates two exact steps: given p it forms the output law
 * q(y) and the divergence D(x) = KL(W(x,.) || q), then it reweights
 * p(x) proportional to p(x) * 2^D(x). The estimate
 * C = log2(sum_x p(x) 2^D(x)) increases monotonically to the true capacity.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(t * |X| * |Y|) for t iterations
 *   Space: O(|X| * |Y|) for the channel and per-symbol tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A grid shows the input probabilities p(x), the divergences D(x), the
 *     output law q(y), and the channel matrix itself.
 *   - The current input symbol is highlighted while its divergence is filled.
 *   - The final frame reports the converged capacity in bits per use.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    channel?: number[][];
}

/** Clamp to a valid stochastic matrix, falling back to a 10% binary channel. */
function sanitizeChannel(raw: number[][] | undefined): number[][] {
    const fallback = [
        [0.9, 0.1],
        [0.1, 0.9],
    ];
    if (!Array.isArray(raw) || raw.length === 0) return fallback;
    const width = Array.isArray(raw[0]) ? raw[0].length : 0;
    if (width === 0 || !raw.every((row) => Array.isArray(row) && row.length === width)) return fallback;
    const clamped = raw.map((row) =>
        row.map((value) => (Number.isFinite(value) && value > 0 ? value : 0)),
    );
    return clamped.map((row) => {
        const total = row.reduce((sum, value) => sum + value, 0);
        return total > 0 ? row.map((value) => value / total) : row.map(() => 1 / width);
    });
}

function cell(row: number, col: number, label: string, value: number, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function buildEntities(
    channel: number[][],
    p: number[],
    q: number[],
    divergence: number[],
    active: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const inputs = channel.length;
    const outputs = channel[0]?.length ?? 0;
    for (let x = 0; x < inputs; x += 1) {
        const state: EntityState = x === active ? "comparing" : "idle";
        entities.push(cell(0, x, `p${x}=${(p[x] ?? 0).toFixed(3)}`, p[x] ?? 0, state));
        entities.push(cell(1, x, `D${x}=${(divergence[x] ?? 0).toFixed(3)}`, divergence[x] ?? 0, state));
    }
    for (let y = 0; y < outputs; y += 1) {
        entities.push(cell(2, y, `q${y}=${(q[y] ?? 0).toFixed(3)}`, q[y] ?? 0, "idle"));
    }
    for (let x = 0; x < inputs; x += 1) {
        for (let y = 0; y < outputs; y += 1) {
            const value = channel[x]?.[y] ?? 0;
            entities.push(cell(3 + x, y, value.toFixed(2), value, "idle"));
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const channel = sanitizeChannel(task.channel);
    const inputs = channel.length;
    const outputs = channel[0]?.length ?? 0;

    let p = Array.from({ length: inputs }, () => 1 / inputs);
    const q = Array.from({ length: outputs }, () => 0);
    const divergence = Array.from({ length: inputs }, () => 0);
    let capacity = 0;
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        active: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: buildEntities(channel, p, q, divergence, active),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            family: "channel-capacity",
            inputs,
            outputs,
            capacity: Number(capacity.toFixed(6)),
            p: p.map((value) => Number(value.toFixed(6))),
            ...extra,
        },
    });

    yield frame(`Channel with ${inputs} inputs and ${outputs} outputs; rows of W are conditional laws P(y|x).`, 0, -1);
    yield frame("Start from a uniform input distribution p(x) = 1/|X|.", 1, -1);

    let previous = -1;
    let converged = false;
    for (let iteration = 0; iteration < 60; iteration += 1) {
        for (let y = 0; y < outputs; y += 1) {
            let sum = 0;
            for (let x = 0; x < inputs; x += 1) sum += (p[x] ?? 0) * (channel[x]?.[y] ?? 0);
            q[y] = sum;
        }
        for (let x = 0; x < inputs; x += 1) {
            let sum = 0;
            for (let y = 0; y < outputs; y += 1) {
                const w = channel[x]?.[y] ?? 0;
                if (w > 0) sum += w * Math.log2(w / Math.max(1e-12, q[y] ?? 0));
            }
            divergence[x] = sum;
        }
        let normalizer = 0;
        for (let x = 0; x < inputs; x += 1) normalizer += (p[x] ?? 0) * 2 ** (divergence[x] ?? 0);
        capacity = Math.log2(Math.max(1e-12, normalizer));
        const next = p.map((value, x) => (value * 2 ** (divergence[x] ?? 0)) / Math.max(1e-12, normalizer));

        if (iteration < 3) {
            yield frame(`Iteration ${iteration + 1}: output law q(y) = sum_x p(x) W(x,y).`, 2, -1);
            yield frame(`Divergences D(x) = KL( W(x,.) || q ) for every input symbol.`, 3, iteration % inputs);
            yield frame(`Reweight p(x) proportional to p(x) * 2^D(x).`, 4, -1);
            yield frame(`Capacity estimate C = ${capacity.toFixed(4)} bits per use.`, 5, -1);
        }
        p = next;
        if (Math.abs(capacity - previous) < 1e-12) {
            converged = true;
            break;
        }
        previous = capacity;
    }

    yield frame(
        converged
            ? `The estimate stopped changing at C = ${capacity.toFixed(4)} bits; iteration converged.`
            : `Iteration budget reached with C = ${capacity.toFixed(4)} bits.`,
        6,
        -1,
        { converged },
    );
    yield frame(`Done: channel capacity is ${capacity.toFixed(4)} bits per channel use.`, 7, -1, { converged });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Capacity is the largest mutual information a channel can pass, and mutual information is a concave function of the input distribution, so a unique best distribution exists. Blahut-Arimoto climbs to it by alternating two closed-form steps: measure how surprising each input's outputs are under the current output law, then shift probability mass toward the inputs whose outputs are easiest to distinguish.",
        invariants: [
            "The input vector p always stays a probability distribution summing to one.",
            "The output law q is exactly the pushforward of p through the channel.",
            "The capacity estimate log2(sum_x p(x) 2^D(x)) never decreases across iterations.",
        ],
        correctness:
            "For fixed output law q, the input law maximizing sum_x p(x) D(x) is the Gibbs reweighting p(x) proportional to p(x) 2^D(x). For fixed p, the output law minimizing the average divergence is the true pushforward q. Alternating the two steps is a coordinate ascent on mutual information, which is bounded and concave, so it converges to the global maximum. The final estimate equals the mutual information at the fixed point.",
        complexityRationale:
            "Each iteration forms q in O(|X||Y|), computes every divergence in O(|X||Y|), and reweights in O(|X|). Running t iterations gives O(t|X||Y|) time. The channel and the per-symbol tables need O(|X||Y|) space.",
        uses: [
            "Designing and comparing communication channels and modulation schemes",
            "Computing achievable rates in network information theory",
            "Sizing error-correcting codes close to the Shannon limit",
        ],
        references: [
            "Arimoto, An algorithm for computing the capacity of arbitrary discrete memoryless channels, IEEE Transactions on Information Theory, 1972",
            "Blahut, Computation of channel capacity and rate-distortion functions, IEEE Transactions on Information Theory, 1972",
            "Cover and Thomas, Elements of Information Theory, Chapter 7",
        ],
        workedExample:
            "For the binary symmetric channel with crossover 0.1 the capacity is 1 - H(0.1), about 0.531 bits. Starting from p = (0.5, 0.5) the divergences are equal, so p stays uniform and the estimate immediately equals that value. For an asymmetric channel the reweighting step moves mass toward the input whose outputs are less ambiguous.",
    },
    id: "blahut-arimoto-channel-capacity",
    name: "Blahut-Arimoto Channel Capacity",
    category: "information-theory",
    complexity: { time: "O(t |X| |Y|)", space: "O(|X| |Y|)" },
    defaultInput: { channel: [[0.9, 0.1], [0.1, 0.9]] },
    visualType: "grid",
    run,
    pseudocode: [
        "input: channel matrix W[x][y] = P(y|x)",
        "start from a uniform input distribution p(x)",
        "compute the output law q(y) = sum over x of p(x) W(x,y)",
        "for each input x compute D(x) = sum over y of W(x,y) log2(W(x,y) / q(y))",
        "reweight p(x) proportional to p(x) times 2^D(x)",
        "estimate capacity C = log2( sum over x of p(x) 2^D(x) )",
        "repeat until C changes by less than a tiny tolerance",
        "done: C is the channel capacity in bits per channel use",
    ],
};

export default module;
