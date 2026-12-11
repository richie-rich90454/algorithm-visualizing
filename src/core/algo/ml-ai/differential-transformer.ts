/**
 * differential-transformer.ts - Differential Attention
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Ordinary attention spreads a little probability over every key, and that
 * noise leaks into the output. Differential attention computes two softmax
 * maps from two halves of the query and key vectors, then subtracts a scaled
 * copy of the second ("noise") map from the first ("signal") map. The scale is
 * a learned lambda. Shared attention patterns cancel, so the result focuses on
 * the keys that one map prefers over the other.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 * d)
 *   Space: O(n^2 + n * d)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per entry of the differential weight matrix.
 *   - Rows are revealed one query at a time; the active row is yellow.
 *   - The final frame reports lambda and the output matrix.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface DifferentialInput {
    queries?: number[][];
    keys?: number[][];
    values?: number[][];
    lambdaQuery1?: number;
    lambdaKey1?: number;
    lambdaQuery2?: number;
    lambdaKey2?: number;
    lambdaInit?: number;
}

export function softmax(row: number[]): number[] {
    if (row.length === 0) {
        return [];
    }
    const max = Math.max(...row);
    const exps = row.map((value) => Math.exp(value - max));
    const total = exps.reduce((sum, value) => sum + value, 0);
    return exps.map((value) => value / total);
}

function dot(a: number[], b: number[]): number {
    let sum = 0;
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i += 1) {
        sum += (a[i] ?? 0) * (b[i] ?? 0);
    }
    return sum;
}

export interface DifferentialResult {
    signal: number[][];
    noise: number[][];
    differential: number[][];
    output: number[][];
    lambda: number;
}

/** Compute the two attention maps, lambda, and the differential output. */
export function differentialAttention(
    Q: number[][],
    K: number[][],
    V: number[][],
    params: { q1: number; k1: number; q2: number; k2: number; init: number },
): DifferentialResult {
    const d = Q[0]?.length ?? 1;
    const d1 = Math.max(1, Math.floor(d / 2));
    const scale1 = Math.sqrt(d1);
    const scale2 = Math.sqrt(Math.max(1, d - d1));
    const signal: number[][] = [];
    const noise: number[][] = [];
    for (let i = 0; i < Q.length; i += 1) {
        const q = Q[i] ?? [];
        const row1 = K.map((key) => dot(q.slice(0, d1), key.slice(0, d1)) / scale1);
        const row2 = K.map((key) => dot(q.slice(d1), key.slice(d1)) / scale2);
        signal.push(softmax(row1));
        noise.push(softmax(row2));
    }
    const lambda = Math.exp(params.q1 * params.k1) - Math.exp(params.q2 * params.k2) + params.init;
    const differential = signal.map((row, i) => row.map((weight, j) => weight - lambda * ((noise[i] ?? [])[j] ?? 0)));
    const output = differential.map((row) => {
        const out = new Array<number>(V[0]?.length ?? 0).fill(0);
        row.forEach((weight, j) => {
            (V[j] ?? []).forEach((value, k) => {
                out[k] = (out[k] ?? 0) + weight * value;
            });
        });
        return out;
    });
    return { signal, noise, differential, output, lambda };
}

function makeCells(matrix: number[][], revealed: number, current: number): VisualEntity[] {
    const entities: VisualEntity[] = [];
    matrix.forEach((row, i) => {
        row.forEach((value, j) => {
            const shown = i < revealed;
            const state: EntityState = i === current ? "comparing" : shown ? "sorted" : "idle";
            entities.push({
                id: `cell-${i}-${j}`,
                type: "cell",
                label: shown ? value.toFixed(3) : "?",
                value: shown ? value : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col: j },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DifferentialInput | null) ?? {};
    const Q: number[][] = task.queries ?? [
        [1, 0.5, 0.2, 0],
        [0, 1, 0.3, 0.1],
        [0.5, 0.5, 1, 0.2],
    ];
    const K: number[][] = task.keys ?? [
        [1, 0, 0.4, 0.1],
        [0.2, 1, 0, 0.5],
        [0.3, 0.2, 1, 0.4],
    ];
    const V: number[][] = task.values ?? [
        [1, 0],
        [0, 1],
        [0.5, 0.5],
    ];
    const params = {
        q1: task.lambdaQuery1 ?? 0.3,
        k1: task.lambdaKey1 ?? 0.2,
        q2: task.lambdaQuery2 ?? 0.1,
        k2: task.lambdaKey2 ?? 0.4,
        init: task.lambdaInit ?? 0.2,
    };
    const result = differentialAttention(Q, K, V, params);
    const n = result.differential.length;
    const flatten = (matrix: number[][]): number[] => matrix.flat();
    const metaBase = {
        lambda: result.lambda,
        signal: flatten(result.signal),
        noise: flatten(result.noise),
        differential: flatten(result.differential),
        output: flatten(result.output),
    };

    let step = 0;
    const emit = (revealed: number, current: number, description: string, codeLineNumber: number): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(result.differential, revealed, current),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { ...metaBase, rows: n, cols: n },
    });

    yield emit(0, -1, `Differential attention over ${n} queries with dimension ${Q[0]?.length ?? 0}.`, 0);
    yield emit(0, -1, `Split each query and key into a signal half and a noise half.`, 1);

    for (let i = 0; i < n; i += 1) {
        yield emit(i, i, `Query ${i}: scaled dot products for both halves.`, 2);
        yield emit(i, i, `Softmax rows: signal [${(result.signal[i] ?? []).map((v) => v.toFixed(3)).join(", ")}], noise [${(result.noise[i] ?? []).map((v) => v.toFixed(3)).join(", ")}].`, 3);
        yield emit(i, i, `Lambda = exp(q1 k1) - exp(q2 k2) + init = ${result.lambda.toFixed(4)}.`, 4);
        yield emit(i, i, `Differential row ${i}: signal minus lambda times noise.`, 5);
        yield emit(i + 1, i, `Output row ${i}: ${(result.output[i] ?? []).map((v) => v.toFixed(3)).join(", ")}.`, 6);
    }

    yield emit(n, -1, `Done: differential weights with row sum ${(1 - result.lambda).toFixed(4)}.`, 7);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Softmax attention never assigns exactly zero to a key, so irrelevant tokens still contribute a little. Differential attention builds two attention maps and subtracts a scaled one from the other. Whatever both maps agree on cancels, leaving the part of the signal map that stands out from the noise map. The subtraction scale is learned rather than fixed.",
        invariants: [
            "Both component maps are row-stochastic.",
            "Each differential row sums to one minus lambda.",
            "Setting the two halves equal makes the noise map equal the signal map.",
            "Lambda is positive when the first exponential exceeds the second.",
        ],
        correctness:
            "Each half of the query and key produces an ordinary scaled dot-product softmax, so both maps are valid probability distributions. Subtracting lambda times the noise row from the signal row is a linear operation, and since each row sums to one the difference sums to one minus lambda. If the two halves are identical the maps coincide and the differential row is one minus lambda times the shared map, which is the noise-cancellation identity. Multiplying by the values then follows the usual attention expectation, and lambda is the stated difference of exponentials plus the initialization constant.",
        complexityRationale:
            "Two n by n score matrices each cost n squared dot products of length at most d, and forming the output multiplies the n by n differential matrix by the n by d value matrix. Both terms are O(n^2 d), and the two attention matrices dominate storage at O(n^2).",
        uses: [
            "Long-context language models that need sharp attention",
            "Vision transformers with redundant background tokens",
            "Any transformer where attention sinks waste probability mass",
        ],
        references: [
            "Ye et al., Differential Transformer, arXiv 2024",
            "Vaswani et al., Attention Is All You Need, NeurIPS 2017",
        ],
        workedExample:
            "With lambda near 0.2 and a signal row (0.7, 0.2, 0.1) against a noise row (0.2, 0.5, 0.3), the differential row is (0.66, 0.1, 0.04), which sums to 0.8 and concentrates more mass on the first key than either map alone.",
    },
    id: "differential-transformer",
    name: "Differential Attention",
    category: "ml-ai",
    complexity: { time: "O(n^2 * d)", space: "O(n^2 + n * d)" },
    defaultInput: {
        queries: [
            [1, 0.5, 0.2, 0],
            [0, 1, 0.3, 0.1],
            [0.5, 0.5, 1, 0.2],
        ],
        keys: [
            [1, 0, 0.4, 0.1],
            [0.2, 1, 0, 0.5],
            [0.3, 0.2, 1, 0.4],
        ],
        values: [
            [1, 0],
            [0, 1],
            [0.5, 0.5],
        ],
        lambdaQuery1: 0.3,
        lambdaKey1: 0.2,
        lambdaQuery2: 0.1,
        lambdaKey2: 0.4,
        lambdaInit: 0.2,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the queries, keys, values, and lambda parameters",
        "split each query and key into a signal half and a noise half",
        "for each query compute the scaled dot products for both halves",
        "softmax each half into the signal map and the noise map",
        "set lambda to exp(q1 dot k1) minus exp(q2 dot k2) plus the initialization",
        "form the differential weights as signal minus lambda times noise",
        "multiply the differential weights by the values to get the output row",
        "done: report the differential weights and output",
    ],
};

export default module;
