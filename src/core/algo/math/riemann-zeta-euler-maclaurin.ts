/**
 * riemann-zeta-euler-maclaurin.ts - Riemann Zeta via Euler-Maclaurin Summation.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For real s > 1 the Riemann zeta function is the sum of n^(-s) over all
 * positive integers. Summing to infinity is impossible, so Euler-Maclaurin
 * replaces the infinite tail after a cutoff N by its integral, a half term,
 * and a short expansion in Bernoulli numbers. Each added correction term
 * shrinks the error dramatically, which is why a modest cutoff already gives
 * many correct digits.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N + K) for cutoff N and K correction terms
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A grid table shows s, N, the running sum, each correction, and the error.
 *   - The row that changed in the current frame is highlighted.
 *   - The last frame reports the final estimate of zeta(s).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** B2, B4, B6, B8, B10. */
const BERNOULLI: readonly number[] = [1 / 6, -1 / 30, 1 / 42, -1 / 30, 5 / 66];
/** (2k)! for k = 1..5. */
const FACTORIAL: readonly number[] = [2, 24, 720, 40320, 3628800];

interface Row {
    field: string;
    value: number | string;
}

function table(rows: Row[], activeRow: number, done: boolean): VisualEntity[] {
    return rows.map((row, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: `${row.field} = ${typeof row.value === "number" ? row.value.toPrecision(12) : row.value}`,
        value: row.value,
        state: (done ? "sorted" : index === activeRow ? "active" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: index, col: 0, field: row.field },
    }));
}

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { s?: number; cutoff?: number; order?: number } | null) ?? {};
    const s = clamp(typeof task.s === "number" && Number.isFinite(task.s) ? task.s : 2, 1.1, 20);
    const cutoff = Math.trunc(clamp(typeof task.cutoff === "number" ? task.cutoff : 10, 2, 40));
    const order = Math.trunc(clamp(typeof task.order === "number" ? task.order : 4, 1, 4));

    let step = 0;
    let partial = 0;
    let total = 0;
    let rising = s;
    let lastCorrection = 0;
    let error = 0;

    const rows = (): Row[] => [
        { field: "s", value: s },
        { field: "N", value: cutoff },
        { field: "partial sum", value: partial },
        { field: "total", value: total },
        { field: "rising", value: rising },
        { field: "correction", value: lastCorrection },
        { field: "error bound", value: error },
    ];

    const emit = (line: number, description: string, activeRow: number, done = false): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: table(rows(), activeRow, done),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { s, cutoff, order, partial, total, rising, correction: lastCorrection, error },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Evaluate zeta(${s}) with cutoff N = ${cutoff} and ${order} Bernoulli corrections.`, 0);

    for (let n = 1; n <= cutoff - 1; n += 1) {
        partial += Math.pow(n, -s);
        yield emit(1, `Add n = ${n}: partial sum = ${partial.toPrecision(12)}.`, 2);
    }

    total = partial;
    const tail = Math.pow(cutoff, 1 - s) / (s - 1);
    total += tail;
    yield emit(2, `Add the tail integral N^(1-s)/(s-1) = ${tail.toPrecision(12)}.`, 3);

    const half = 0.5 * Math.pow(cutoff, -s);
    total += half;
    yield emit(3, `Add the half term (1/2) N^(-s) = ${half.toPrecision(12)}.`, 3);

    for (let k = 1; k <= order; k += 1) {
        if (k > 1) rising *= (s + 2 * k - 3) * (s + 2 * k - 2);
        yield emit(4, `k = ${k}: rising factorial s(s+1)...(s+${2 * k - 2}) = ${rising.toPrecision(12)}.`, 4);
        const correction =
            ((BERNOULLI[k - 1] as number) / (FACTORIAL[k - 1] as number)) *
            rising *
            Math.pow(cutoff, -s - 2 * k + 1);
        lastCorrection = correction;
        total += correction;
        yield emit(5, `k = ${k}: correction = ${correction.toExponential(6)}; running zeta = ${total.toPrecision(14)}.`, 5);
    }

    const nextRising = rising * (s + 2 * order - 1) * (s + 2 * order);
    error = Math.abs(
        ((BERNOULLI[order] as number) / (FACTORIAL[order] as number)) *
            nextRising *
            Math.pow(cutoff, -s - 2 * (order + 1) + 1),
    );
    yield emit(6, `Estimate the remainder from the next correction: about ${error.toExponential(3)}.`, 6);

    yield emit(7, `Done: zeta(${s}) is approximately ${total.toPrecision(14)}.`, 3, true);
}

const module: AlgorithmModule = {
    id: "riemann-zeta-euler-maclaurin",
    name: "Riemann Zeta (Euler-Maclaurin)",
    category: "math",
    complexity: { time: "O(N + K)", space: "O(1)" },
    defaultInput: { s: 2, cutoff: 10, order: 4 },
    visualType: "grid",
    run,
    pseudocode: [
        "choose s > 1, a cutoff N, and the Bernoulli numbers B2, B4, ...",
        "sum the first N - 1 terms: S = sum over n of n^(-s)",
        "add the tail integral N^(1-s) / (s - 1)",
        "add the half term (1/2) N^(-s)",
        "for k = 1 to K: form the rising factorial s(s+1)...(s+2k-2)",
        "add the correction (B_2k / (2k)!) * rising * N^(-s-2k+1)",
        "estimate the error from the next correction term",
        "done: report zeta(s) as the running total",
    ],
    education: {
        intuition:
            "The zeta sum converges slowly near s = 1, so term-by-term addition wastes effort. Euler-Maclaurin says that the tail of a smooth sum is well described by an integral plus endpoint corrections. The integral is exact for the bulk, and the Bernoulli corrections fix the boundary layer, so a short sum plus a few corrections beats a very long sum.",
        invariants: [
            "The running total always equals the partial sum plus every correction applied so far.",
            "The correction magnitudes shrink rapidly once N exceeds s.",
            "The true zeta(s) lies within the estimated remainder of the running total.",
        ],
        correctness:
            "Euler-Maclaurin is an exact identity: the finite sum equals the integral plus half the endpoints plus a Bernoulli-weighted derivative term plus an explicit remainder. Truncating after K terms leaves only the remainder, whose magnitude is bounded by the next term for a completely monotone summand, which n^(-s) is when s > 1. The running total is therefore a certified approximation rather than a heuristic.",
        complexityRationale:
            "The direct part costs one power per integer up to N, and each correction costs constant time, so the total is O(N + K). Only a fixed set of scalars is stored, so the space is constant regardless of N.",
        uses: [
            "High-precision evaluation of zeta values and related constants",
            "Asymptotic analysis and analytic number theory",
            "Regularizing divergent sums in physics",
            "Benchmarking series acceleration methods",
        ],
        references: [
            "Apostol, Introduction to Analytic Number Theory, Chapter 3",
            "Euler, Institutiones Calculi Differentialis, 1755",
            "Maclaurin, A Treatise of Fluxions, 1742",
        ],
        workedExample:
            "For s = 2 and N = 10 the first nine terms sum to about 1.53976773. The tail integral is 0.1, the half term is 0.005, and four corrections add about 0.00016633 in total. The result 1.64493407 matches pi squared over six.",
    },
};

export default module;
