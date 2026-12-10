/**
 * bessel-j0-series.ts - Bessel Function J0 by Power Series.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Bessel function of the first kind of order zero solves the radial wave
 * equation and appears whenever a problem has circular symmetry. Its power
 * series alternates and converges for every x: each new term is the previous
 * one multiplied by -(x/2)^2 / m^2. Summing until the term drops below a
 * tolerance gives a simple, accurate evaluation with no special functions.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T) for T terms until convergence
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A grid table shows the term index m, the current term, and the sum.
 *   - The term row is highlighted while it is being folded into the sum.
 *   - The final frame reports J0(x) and whether the tolerance was reached.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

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
    const task = (input as { x?: number; tolerance?: number; maxTerms?: number } | null) ?? {};
    const x = clamp(typeof task.x === "number" && Number.isFinite(task.x) ? task.x : 2.5, -50, 50);
    const tolerance = clamp(typeof task.tolerance === "number" ? task.tolerance : 1e-12, 1e-15, 1e-3);
    const maxTerms = Math.trunc(clamp(typeof task.maxTerms === "number" ? task.maxTerms : 60, 1, 100));

    const halfSquared = (x / 2) * (x / 2);
    let step = 0;
    let m = 0;
    let term = 1;
    let sum = 1;
    let converged = false;

    const rows = (): Row[] => [
        { field: "x", value: x },
        { field: "m", value: m },
        { field: "term", value: term },
        { field: "sum", value: sum },
    ];

    const emit = (line: number, description: string, activeRow: number, done = false): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: table(rows(), activeRow, done),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { x, m, term, sum, converged, tolerance },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Start J0(${x}) with m = 0, term = 1, and sum = 1.`, 2);

    while (m < maxTerms) {
        yield emit(1, `Round ${m + 1}: test the term against the ${tolerance.toExponential(0)} tolerance.`, 1);

        m += 1;
        term = (-term * halfSquared) / (m * m);
        yield emit(2, `m = ${m}: term = -term * (x/2)^2 / m^2 = ${term.toExponential(6)}.`, 2);

        sum += term;
        yield emit(3, `Add the term: sum = ${sum.toPrecision(14)}.`, 3);

        if (Math.abs(term) < tolerance) {
            converged = true;
            yield emit(4, `|term| < tolerance, so stop after ${m} terms.`, 2);
            break;
        }
    }

    yield emit(5, `Done: J0(${x}) is approximately ${sum.toPrecision(14)} after ${m} terms.`, 3, true);
}

const module: AlgorithmModule = {
    id: "bessel-j0-series",
    name: "Bessel J0 (Power Series)",
    category: "math",
    complexity: { time: "O(T)", space: "O(1)" },
    defaultInput: { x: 2.5, tolerance: 1e-12, maxTerms: 60 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with x, m = 0, term = 1, and partial sum S = 1",
        "repeat while m < maxTerms:",
        "increment m and update term = -term * (x/2)^2 / m^2",
        "add term to S",
        "if |term| < tolerance, stop early",
        "done: report J0(x) as S after m terms",
    ],
    education: {
        intuition:
            "J0 is the circular analog of a cosine wave: it starts at one, oscillates, and decays as x grows. The series builds it from alternating even powers, and each term is the previous one scaled by a factor that shrinks like 1/m^2, so only a few dozen terms are ever needed for double precision.",
        invariants: [
            "The stored term always equals (-1)^m (x/2)^(2m) / (m!)^2.",
            "The partial sum is the m-th Taylor polynomial of J0 at zero.",
            "The magnitude of the term eventually decreases monotonically.",
        ],
        correctness:
            "The term recurrence is an exact rearrangement of the ratio between consecutive series coefficients, so by induction the stored term matches the series definition. The partial sums of an absolutely convergent series converge to J0(x) for every real x, and the stopping rule only fires once the remaining tail is smaller than the tolerance in practice.",
        complexityRationale:
            "Each iteration performs two multiplications and one division, so the cost is proportional to the number of terms T. For fixed x, T grows slowly with the requested precision because the terms decay factorially. Only a few scalars are stored.",
        uses: [
            "Heat conduction and vibration in circular domains",
            "Diffraction through a circular aperture",
            "Frequency modulation and signal processing",
            "Radial basis kernels in numerical analysis",
        ],
        references: [
            "Abramowitz and Stegun, Handbook of Mathematical Functions, Chapter 9",
            "Watson, A Treatise on the Theory of Bessel Functions, 1922",
            "NIST Digital Library of Mathematical Functions, Section 10.2",
        ],
        workedExample:
            "For x = 2.5 the first terms are 1, -1.5625, 0.61035, -0.10596, 0.01035, and so on. The alternating sum settles near -0.04838, the known value of J0(2.5).",
    },
};

export default module;
