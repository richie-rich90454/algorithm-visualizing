/**
 * mantel-test.ts - Mantel Matrix Correlation Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Mantel test asks whether two distance matrices agree. For example, do
 * genetic distances between populations increase with their geographic
 * distances? The upper triangle of each matrix is flattened into a vector and
 * the two vectors are correlated. Because matrix entries are not independent,
 * the null distribution comes from relabeling one matrix: permute its rows and
 * columns together, recompute the correlation, and count how often the
 * permuted value is at least as extreme as the observed one. Enumerating every
 * permutation gives an exact p-value.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n! * n^2) for exact enumeration over n objects
 *   Space: O(n^2) for the two matrices and a permutation buffer
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A grid stacks matrix A over the permuted matrix B.
 *   - The summary row tracks the observed and current correlation plus the
 *     running count of extreme permutations.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

function upperPairs(matrix: Matrix): number[] {
    const out: number[] = [];
    for (let i = 0; i < matrix.length; i += 1) {
        for (let j = i + 1; j < matrix.length; j += 1) out.push(matrix[i]?.[j] ?? 0);
    }
    return out;
}

function pearson(a: number[], b: number[]): number {
    const n = Math.min(a.length, b.length);
    if (n === 0) return 0;
    let meanA = 0;
    let meanB = 0;
    for (let i = 0; i < n; i += 1) {
        meanA += a[i] ?? 0;
        meanB += b[i] ?? 0;
    }
    meanA /= n;
    meanB /= n;
    let covariance = 0;
    let varianceA = 0;
    let varianceB = 0;
    for (let i = 0; i < n; i += 1) {
        const da = (a[i] ?? 0) - meanA;
        const db = (b[i] ?? 0) - meanB;
        covariance += da * db;
        varianceA += da * da;
        varianceB += db * db;
    }
    const denominator = Math.sqrt(varianceA * varianceB);
    return denominator === 0 ? 0 : covariance / denominator;
}

function permutations(n: number): number[][] {
    const result: number[][] = [];
    const current = Array.from({ length: n }, (_v, i) => i);
    const recurse = (k: number): void => {
        if (k === n) {
            result.push([...current]);
            return;
        }
        for (let i = k; i < n; i += 1) {
            const tmp = current[k] as number;
            current[k] = current[i] as number;
            current[i] = tmp;
            recurse(k + 1);
            const back = current[k] as number;
            current[k] = current[i] as number;
            current[i] = back;
        }
    };
    recurse(0);
    return result;
}

interface Snapshot {
    a: Matrix;
    b: Matrix;
    order: number[];
    observed: number;
    current: number;
    extreme: number;
    pValue: number;
    revealed: number;
    counted: boolean;
}

function makeCells(snapshot: Snapshot): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const n = snapshot.a.length;
    const cell = (row: number, col: number, label: string, value: number, state: EntityState, metadata: Record<string, number | string>): void => {
        entities.push({
            id: `cell-${row}-${col}`,
            type: "cell",
            label,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row, col, ...metadata },
        });
    };
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            const pairIndex = i < j ? (i * (2 * n - i - 1)) / 2 + (j - i - 1) : -1;
            const revealed = i < j && pairIndex < snapshot.revealed;
            cell(i, j, (snapshot.a[i]?.[j] ?? 0).toFixed(0), snapshot.a[i]?.[j] ?? 0, revealed ? "comparing" : "idle", { matrix: "A", i, j });
            const pi = snapshot.order[i] ?? i;
            const pj = snapshot.order[j] ?? j;
            cell(n + i, j, (snapshot.b[pi]?.[pj] ?? 0).toFixed(0), snapshot.b[pi]?.[pj] ?? 0, i === j ? "idle" : "active", { matrix: "B", i, j });
        }
    }
    const summary = [
        { label: `r=${snapshot.observed.toFixed(3)}`, value: snapshot.observed, state: "sorted" as EntityState },
        { label: `r*=${snapshot.current.toFixed(3)}`, value: snapshot.current, state: "comparing" as EntityState },
        { label: `ext=${snapshot.extreme}`, value: snapshot.extreme, state: "highlight" as EntityState },
        { label: `p=${snapshot.pValue.toFixed(4)}`, value: snapshot.pValue, state: snapshot.counted ? "sorted" as EntityState : "idle" as EntityState },
    ];
    summary.forEach((entry, col) => cell(2 * n, col, entry.label, entry.value, entry.state, { matrix: "summary", col }));
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: Matrix; b?: Matrix } | null) ?? {};
    const rawA: Matrix = task.a ?? [
        [0, 9, 3, 6, 11],
        [9, 0, 7, 4, 2],
        [3, 7, 0, 5, 8],
        [6, 4, 5, 0, 1],
        [11, 2, 8, 1, 0],
    ];
    const rawB: Matrix = task.b ?? [
        [0, 2, 6, 5, 7],
        [2, 0, 4, 3, 5],
        [6, 4, 0, 4, 6],
        [5, 3, 4, 0, 2],
        [7, 5, 6, 2, 0],
    ];
    const n = Math.min(6, rawA.length, rawB.length);
    const a: Matrix = rawA.slice(0, n).map((row) => row.slice(0, n));
    const b: Matrix = rawB.slice(0, n).map((row) => row.slice(0, n));

    const pairsA = upperPairs(a);
    const pairsB = upperPairs(b);
    const observed = pearson(pairsA, pairsB);
    const allOrders = permutations(n);
    const threshold = Math.abs(observed) - 1e-12;
    const statistics = allOrders.map((order) => {
        const permuted = order.map((i) => order.map((j) => b[i]?.[j] ?? 0));
        return pearson(pairsA, upperPairs(permuted));
    });
    const extremeTotal = statistics.filter((r) => Math.abs(r) >= threshold).length;
    const pValue = extremeTotal / Math.max(1, statistics.length);

    let step = 0;
    let revealed = 0;
    let extreme = 0;
    let current = observed;
    let counted = false;

    const meta = (extra: Record<string, MetaValue> = {}): Record<string, MetaValue> => ({
        n,
        pairCount: pairsA.length,
        permutationCount: allOrders.length,
        observedR: observed,
        currentR: current,
        extreme,
        pValue,
        a,
        b,
        ...extra,
    });

    const frame = (description: string, codeLineNumber: number, order: number[] = Array.from({ length: n }, (_v, i) => i)): VisualFrame => ({
        stepNumber: step,
        entities: makeCells({ a, b, order, observed, current, extreme, pValue, revealed, counted }),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: meta(),
    });

    yield frame(`Read two symmetric ${n} by ${n} distance matrices.`, 0);
    step += 1;

    for (let index = 0; index < pairsA.length; index += 1) {
        revealed = index + 1;
        yield frame(`Pair ${index}: A = ${(pairsA[index] ?? 0).toFixed(0)} and B = ${(pairsB[index] ?? 0).toFixed(0)}.`, 1);
        step += 1;
    }

    yield frame(`Observed correlation across the ${pairsA.length} upper-triangle pairs is ${observed.toFixed(4)}.`, 2);
    step += 1;

    yield frame(`Enumerate all ${allOrders.length} permutations of the matrix labels.`, 3);
    step += 1;

    for (let index = 0; index < allOrders.length; index += 1) {
        const order = allOrders[index] as number[];
        current = statistics[index] ?? 0;
        if (Math.abs(current) >= threshold) extreme += 1;
        yield frame(`Permutation ${index + 1}: r = ${current.toFixed(4)}; ${extreme} extreme so far.`, 4, order);
        step += 1;
    }

    counted = true;
    yield frame(`${extreme} of ${allOrders.length} permutations are at least as extreme as observed.`, 5);
    step += 1;

    yield frame(`Exact two-sided p-value is ${pValue.toFixed(4)}.`, 6);
    step += 1;

    yield frame(`Done: Mantel correlation ${observed.toFixed(4)} with exact p = ${pValue.toFixed(4)}.`, 7);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Two distance matrices describe the same objects in different ways, such as genetic and geographic distance. The Mantel test measures whether large entries in one tend to line up with large entries in the other. Because each entry is reused across rows, ordinary correlation p-values are too optimistic, so the test builds its null distribution by shuffling the labels of one matrix and seeing how often chance alone produces a correlation as strong.",
        invariants: [
            "The row and column permutation keeps each matrix symmetric.",
            "The observed permutation is included, so the exact p-value is at least one over the number of permutations.",
            "The p-value is the fraction of permutations with absolute correlation at least the observed magnitude.",
        ],
        correctness:
            "Under the null hypothesis the labels of one matrix are exchangeable, so every permutation of its rows and columns is equally likely. The observed statistic is one draw from that finite set, and counting the permutations whose absolute correlation is at least as large gives the exact two-sided probability under exchangeability. Perfect agreement yields a correlation of one.",
        complexityRationale:
            "There are n! permutations, and each recomputes O(n^2) entries and a correlation over O(n^2) pairs, so exact enumeration costs O(n! n^2) time. The two matrices and the permutation buffer use O(n^2) space.",
        uses: [
            "Testing spatial structure of genetic variation against geography",
            "Comparing ecological distance matrices",
            "Any matrix-correlation question with an exchangeability null",
        ],
        references: [
            "Mantel, The Detection of Disease Clustering, Cancer Research 1967",
            "Legendre and Legendre, Numerical Ecology, Chapter on matrix comparison",
        ],
        workedExample:
            "With five objects the upper triangle has ten entries. The observed correlation between the genetic and geographic distances might be 0.42. Enumerating all 120 relabelings of the geographic matrix shows how often a correlation of magnitude 0.42 or more appears by chance, and that fraction is the exact p-value.",
    },
    id: "mantel-test",
    name: "Mantel Test",
    category: "statistics-probability",
    complexity: { time: "O(n! * n^2)", space: "O(n^2)" },
    defaultInput: {
        a: [
            [0, 9, 3, 6, 11],
            [9, 0, 7, 4, 2],
            [3, 7, 0, 5, 8],
            [6, 4, 5, 0, 1],
            [11, 2, 8, 1, 0],
        ],
        b: [
            [0, 2, 6, 5, 7],
            [2, 0, 4, 3, 5],
            [6, 4, 0, 4, 6],
            [5, 3, 4, 0, 2],
            [7, 5, 6, 2, 0],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the two symmetric distance matrices",
        "collect the upper-triangle pairs into two vectors",
        "compute the observed correlation between the vectors",
        "enumerate every permutation of the labels",
        "recompute the correlation with one matrix permuted",
        "count permutations at least as extreme as observed",
        "divide the count by the number of permutations",
        "done: report the observed r and the exact p-value",
    ],
};

export default module;
