/**
 * prony-method.ts - Prony's Method for Exponential Parameter Estimation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Prony's method fits a signal that is a sum of a few exponentials,
 * x[n] = A1 r1^n + ... + Ap rp^n. It first solves a linear prediction that
 * relates each sample to the previous p samples, then finds the exponential
 * bases as roots of the prediction polynomial, and finally solves a
 * Vandermonde system for the amplitudes. With 2p samples the fit is exact.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(p^3 + N p^2) in general, O(1) for the two-term demo
 *   Space: O(p^2 + N) for the system and samples
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A three-row grid shows the samples, prediction coefficients, roots,
 *     amplitudes, and the reconstruction residual.
 *   - The newest value is yellow; settled values are green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const LABELS = ["x0", "x1", "x2", "x3", "a1", "a2", "root1", "root2", "A1", "A2", "residual", "ok"];

/** Build the twelve display cells, revealing up to the given index. */
function makeCells(values: number[], revealed: number): VisualEntity[] {
    return values.map((value, index) => {
        const state: EntityState =
            index > revealed ? "unvisited" : index === revealed ? "active" : "sorted";
        return {
            id: `cell-${index}`,
            type: "cell" as const,
            label: `${LABELS[index] ?? String(index)}=${Number.isFinite(value) ? value.toFixed(4) : "?"}`,
            value: Number.isFinite(value) ? value : 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: Math.floor(index / 4), col: index % 4, index },
        };
    });
}

/** Solve the 2 by 2 system [a b; c d] [x y] = [e f], or null if singular. */
function solve2(
    a: number,
    b: number,
    c: number,
    d: number,
    e: number,
    f: number,
): [number, number] | null {
    const determinant = a * d - b * c;
    if (Math.abs(determinant) < 1e-12) {
        return null;
    }
    return [(e * d - b * f) / determinant, (a * f - e * c) / determinant];
}

/** The Prony generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { samples?: number[]; bases?: number[]; amplitudes?: number[] } | null) ?? {};
    let samples: number[];
    if (Array.isArray(task.samples) && task.samples.length >= 4) {
        samples = task.samples.slice(0, 4).map((s) => Number(s) || 0);
    } else {
        const bases = Array.isArray(task.bases) && task.bases.length >= 2 ? task.bases : [0.5, 2];
        const amplitudes =
            Array.isArray(task.amplitudes) && task.amplitudes.length >= 2
                ? task.amplitudes
                : [3, 2];
        samples = Array.from(
            { length: 4 },
            (_unused, n) =>
                (amplitudes[0] ?? 0) * (bases[0] ?? 0) ** n +
                (amplitudes[1] ?? 0) * (bases[1] ?? 0) ** n,
        );
    }
    const [x0, x1, x2, x3] = samples as [number, number, number, number];

    const solution = solve2(x1, x0, x2, x1, x2, x3);
    const a1 = solution?.[0] ?? 0;
    const a2 = solution?.[1] ?? 0;

    const discriminant = a1 * a1 + 4 * a2;
    const rootA = discriminant >= 0 ? (a1 + Math.sqrt(discriminant)) / 2 : a1 / 2;
    const rootB = discriminant >= 0 ? (a1 - Math.sqrt(discriminant)) / 2 : a1 / 2;
    const roots = [Math.min(rootA, rootB), Math.max(rootA, rootB)];
    const [r1, r2] = roots as [number, number];

    const amplitudeSystem = solve2(1, 1, r1, r2, x0, x1);
    const amplitudes = amplitudeSystem ?? [x0, 0];
    const [A1, A2] = amplitudes as [number, number];

    const reconstructed = samples.map((_unused, n) => A1 * r1 ** n + A2 * r2 ** n);
    const residual = Math.max(
        ...samples.map((value, n) => Math.abs(value - (reconstructed[n] ?? 0))),
    );
    const ok = residual < 1e-9 && solution !== null && amplitudeSystem !== null;

    const values = [x0, x1, x2, x3, a1, a2, r1, r2, A1, A2, residual, ok ? 1 : 0];
    const base = { samples: [...samples], residual, ok };
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(values, 3),
        edges: [],
        description: `Four samples ${samples.map((s) => s.toFixed(3)).join(", ")} from a sum of two exponentials.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...base, coefficients: [], roots: [], amplitudes: [] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, 3),
        edges: [],
        description: "Each sample should satisfy x[n] = a1 x[n-1] + a2 x[n-2] for n = 2 and 3.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { ...base, coefficients: [], roots: [], amplitudes: [] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, 3),
        edges: [],
        description: "The two prediction equations form a 2 by 2 Hankel system on the samples.",
        codeLineNumber: 2,
        layout: "grid",
        meta: { ...base, coefficients: [], roots: [], amplitudes: [] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, 5),
        edges: [],
        description: `Solving gives a1 = ${a1.toFixed(4)} and a2 = ${a2.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { ...base, coefficients: [a1, a2], roots: [], amplitudes: [] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, 5),
        edges: [],
        description: `Characteristic polynomial t^2 - ${a1.toFixed(4)} t - ${(-a2).toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { ...base, coefficients: [a1, a2], roots: [], amplitudes: [] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, 7),
        edges: [],
        description: `The roots are ${r1.toFixed(4)} and ${r2.toFixed(4)}; they are the exponential bases.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...base, coefficients: [a1, a2], roots, amplitudes: [] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, 9),
        edges: [],
        description: `The Vandermonde system gives amplitudes A1 = ${A1.toFixed(4)} and A2 = ${A2.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...base, coefficients: [a1, a2], roots, amplitudes },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, 10),
        edges: [],
        description: `Reconstructing every sample leaves a maximum residual of ${residual.toExponential(2)}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { ...base, coefficients: [a1, a2], roots, amplitudes, reconstructed },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(values, 11),
        edges: [],
        description: `Done: bases [${r1.toFixed(3)}, ${r2.toFixed(3)}], amplitudes [${A1.toFixed(3)}, ${A2.toFixed(3)}], fit ${ok ? "exact" : "approximate"}.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: { ...base, coefficients: [a1, a2], roots, amplitudes, reconstructed, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If a signal is a mix of a few exponentials, then a fixed recipe of recent samples reproduces the next one no matter where you are in the sequence. That recipe is the linear prediction. Its polynomial has the exponential growth rates as roots; once those are known, the remaining problem is a simple system that recovers how much of each exponential is present.",
        invariants: [
            "Every interior sample satisfies the linear prediction with the recovered coefficients.",
            "The characteristic polynomial's roots are the exponential bases.",
            "The amplitudes reproduce the first p samples exactly in the noiseless case.",
        ],
        correctness:
            "For x[n] = sum of Ak rk^n, the sequence satisfies a linear recurrence whose characteristic polynomial is the product of (t - rk). Solving the Hankel system recovers the recurrence coefficients, factoring the polynomial recovers the bases, and the Vandermonde system matches the first p samples to recover the amplitudes. When 2p samples are exact and the bases are distinct, both systems are nonsingular, so the reconstruction agrees with the input at every sample.",
        complexityRationale:
            "Building and solving the p by p prediction system is O(p^3) with dense elimination, and evaluating the reconstruction over N samples is O(N p). The samples, the system, and the coefficient vectors use O(N + p^2) space.",
        uses: [
            "Estimating decay rates and frequencies in measured signals",
            "System identification of linear recurrences",
            "Short-term prediction in audio and biomedical processing",
        ],
        references: [
            "de Prony, Essai experimente analytique sur les lois de la resistance des fluides, Journal de l'Ecole Polytechnique, 1795",
            "Marple, Digital Spectral Analysis with Applications, Chapter 11",
        ],
        workedExample:
            "For x[n] = 3 times 0.5^n plus 2 times 2^n the samples are 5, 5.5, 8.75, 16.375. The prediction system gives a1 = 2.5 and a2 = -1, whose polynomial t^2 - 2.5 t + 1 factors as (t - 0.5)(t - 2). The Vandermonde system then returns amplitudes 3 and 2 and the reconstruction is exact.",
    },
    id: "prony-method",
    name: "Prony's Method",
    category: "numerical-optimization",
    complexity: { time: "O(p^3 + N p^2)", space: "O(p^2 + N)" },
    defaultInput: { bases: [0.5, 2], amplitudes: [3, 2] },
    visualType: "grid",
    run,
    pseudocode: [
        "collect at least twice as many samples as expected exponentials",
        "write the linear prediction x[n] = a1 x[n-1] + ... + ap x[n-p]",
        "build the Hankel system from the samples",
        "solve the system for the prediction coefficients",
        "form the characteristic polynomial from the coefficients",
        "find its roots, which are the exponential bases",
        "solve the Vandermonde system for the amplitudes",
        "reconstruct the samples and compare with the input",
        "done: report bases, amplitudes, and the residual",
    ],
};

export default module;
