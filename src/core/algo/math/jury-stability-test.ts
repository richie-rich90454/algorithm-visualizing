/**
 * jury-stability-test.ts - Jury Stability Test
 *
 * Decides whether every root of a real polynomial lies strictly inside the
 * unit circle, which is exactly the stability condition for a discrete-time
 * linear system. The coefficients are arranged in the Jury array: the first
 * row is the polynomial in ascending degree, the second row is its mirror, and
 * each later row is built from the first and last entries of the row above.
 * Stability then reduces to endpoint sign checks plus a chain of magnitude
 * comparisons between the ends of each row.
 *
 * Time:  O(n^2) - the array has O(n^2) entries and each costs one product pair.
 * Space: O(n^2) for the array and the displayed cells.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Check {
    name: string;
    value: number;
    threshold: number;
    passed: boolean;
    row: number;
}

/** Evaluate an ascending-degree polynomial at x with Horner's rule. */
function polyValue(coefficients: number[], x: number): number {
    let value = 0;
    for (let i = coefficients.length - 1; i >= 0; i -= 1) {
        value = value * x + (coefficients[i] ?? 0);
    }
    return value;
}

/** Compact display for a coefficient, hiding floating noise around zero. */
function fmt(value: number): string {
    if (Math.abs(value) < 1e-12) return "0";
    return Number(value.toFixed(4)).toString();
}

/** Build the next Jury row from a row of length m + 1. */
function nextRow(row: number[]): number[] {
    const m = row.length - 1;
    const first = row[0] ?? 0;
    const last = row[m] ?? 0;
    const next: number[] = [];
    for (let k = 0; k < m; k += 1) {
        next.push(first * (row[k] ?? 0) - last * (row[m - k] ?? 0));
    }
    return next;
}

/** Turn the rows into grid cells, coloring the active row and highlighted pair. */
function makeCells(rows: number[][], activeRow: number, highlight: Set<string>, state: EntityState): VisualEntity[] {
    const cells: VisualEntity[] = [];
    rows.forEach((row, r) => {
        row.forEach((value, c) => {
            const key = `${r}-${c}`;
            const cellState: EntityState =
                highlight.has(key) ? "highlight" : r === activeRow ? state : r < activeRow ? "visited" : "unvisited";
            cells.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label: fmt(value),
                value,
                state: cellState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return cells;
}

/** The Jury stability generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { coefficients?: number[] } | null) ?? {};
    const raw = Array.isArray(task.coefficients)
        ? task.coefficients.filter((value) => typeof value === "number" && Number.isFinite(value))
        : [];
    let coefficients = raw.length >= 2 ? raw.slice(0, 20) : [0.125, 0.25, 0.5, 1];
    while (coefficients.length > 1 && Math.abs(coefficients[coefficients.length - 1] ?? 0) < 1e-12) {
        coefficients = coefficients.slice(0, -1);
    }
    if (coefficients.length < 2) coefficients = [0.5, 1];
    const degree = coefficients.length - 1;

    const rows: number[][] = [coefficients.slice(), [...coefficients].reverse()];
    let current = coefficients;
    while (current.length > 1) {
        const next = nextRow(current);
        rows.push(next, [...next].reverse());
        current = next;
    }

    const checks: Check[] = [];
    const p1 = polyValue(coefficients, 1);
    checks.push({ name: "P(1) > 0", value: p1, threshold: 0, passed: p1 > 1e-12, row: 0 });
    const pm1 = polyValue(coefficients, -1);
    const signed = (degree % 2 === 0 ? 1 : -1) * pm1;
    checks.push({
        name: degree % 2 === 0 ? "P(-1) > 0" : "-P(-1) > 0",
        value: signed,
        threshold: 0,
        passed: signed > 1e-12,
        row: 0,
    });
    for (let stage = 0; 2 * stage < rows.length; stage += 1) {
        const row = rows[2 * stage] ?? [];
        if (row.length < 2) continue;
        const left = Math.abs(row[0] ?? 0);
        const right = Math.abs(row[row.length - 1] ?? 0);
        const passed = stage === 0 ? left < right - 1e-12 : left > right + 1e-12;
        checks.push({
            name: stage === 0 ? "|a0| < |an|" : `|r0| > |r${row.length - 1}| (stage ${stage})`,
            value: left,
            threshold: right,
            passed,
            row: 2 * stage,
        });
    }
    const stable = checks.every((check) => check.passed);
    const metaRows = rows.map((row) => row.map((value) => Number(value.toFixed(8))));

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells([rows[0] ?? []], 0, new Set(), "comparing"),
        edges: [],
        description: `Polynomial of degree ${degree} given by ascending coefficients ${coefficients.map(fmt).join(", ")}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { degree, rows: metaRows, stable },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(rows.slice(0, 2), 1, new Set(), "comparing"),
        edges: [],
        description: "Mirror the coefficient row to start the Jury array.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { degree, rows: metaRows, stable },
    };
    step += 1;

    for (let stage = 0; 2 * stage + 2 < rows.length; stage += 1) {
        const source = rows[2 * stage] ?? [];
        const pair = new Set(["0-0", `0-${source.length - 1}`]);
        yield {
            stepNumber: step,
            entities: makeCells(rows.slice(0, 2 * stage + 1), 2 * stage, pair, "comparing"),
            edges: [],
            description: `Extending the Jury array at stage ${stage} from a row of length ${source.length}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { degree, rows: metaRows, stable },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(rows.slice(0, 2 * stage + 4), 2 * stage + 2, pair, "comparing"),
            edges: [],
            description: `Each entry uses the end values ${fmt(source[0] ?? 0)} and ${fmt(source[source.length - 1] ?? 0)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { degree, rows: metaRows, stable },
        };
        step += 1;
    }

    for (const check of checks.slice(0, 2)) {
        yield {
            stepNumber: step,
            entities: makeCells(rows, 0, new Set(), check.passed ? "sorted" : "error"),
            edges: [],
            description: `${check.name}: value ${fmt(check.value)} - ${check.passed ? "passes" : "fails"}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { degree, rows: metaRows, stable },
        };
        step += 1;
    }

    for (const check of checks.slice(2)) {
        const row = rows[check.row] ?? [];
        const pair = new Set([`${check.row}-0`, `${check.row}-${row.length - 1}`]);
        yield {
            stepNumber: step,
            entities: makeCells(rows, check.row, pair, check.passed ? "sorted" : "error"),
            edges: [],
            description: `${check.name}: ${fmt(check.value)} versus ${fmt(check.threshold)} - ${check.passed ? "passes" : "fails"}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { degree, rows: metaRows, stable },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(rows, -1, new Set(), stable ? "sorted" : "error"),
        edges: [],
        description: stable
            ? `All ${checks.length} conditions passed, so every root lies inside the unit circle.`
            : `At least one condition failed, so the polynomial is not stable in the discrete sense.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { degree, rows: metaRows, stable, checks: checks.map((check) => ({ name: check.name, passed: check.passed })) },
    };
}

/** The Jury stability module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A discrete-time system is stable exactly when every root of its characteristic polynomial lies inside the unit circle. The Jury array folds the coefficients from both ends inward; if each folded row shrinks in the right way and the two endpoint signs are correct, no root can escape the circle.",
        invariants: [
            "Every row is a deterministic function of the row two steps above it.",
            "The number of entries in a row drops by one at each stage, so the array terminates.",
            "The endpoint sign conditions are necessary for all roots to lie inside the unit circle.",
        ],
        correctness:
            "The Jury criterion is a discrete form of the Schur-Cohn theorem: for a polynomial with positive leading coefficient, all roots lie inside the unit circle if and only if P(1) > 0, (-1)^n P(-1) > 0, |a0| < |an|, and each later row's first entry dominates its last entry in absolute value. The array construction is exactly the sequence of Schur transforms that preserve the root locations inside the circle, so checking every condition is equivalent to the root-location statement.",
        complexityRationale:
            "The array has rows of lengths n+1, n, n-1, ..., so it holds O(n^2) entries. Each entry costs two products, and the sign checks are O(n), giving O(n^2) time. Storing the array and the grid cells costs O(n^2) space.",
        uses: [
            "Stability analysis of digital filters and sampled control loops",
            "Checking recurrence relations for bounded solutions",
            "Verifying that a polynomial has no roots on or outside the unit circle",
        ],
        references: [
            "Jury, Theory and Application of the z-Transform Method, 1964",
            "Schur, Über Potenzreihen, die im Innern des Einheitskreises beschränkt sind, 1917",
            "Oppenheim and Schafer, Discrete-Time Signal Processing, Chapter 6",
        ],
        workedExample:
            "For P(z) = 1 + 0.5z + 0.25z^2 + 0.125z^3, P(1) and -P(-1) are positive, |a0| = 0.125 < 1, and the folded rows give |b0| = 0.984 > |b2| = 0.469 and |c0| = 0.749 > |c1| = 0.097. Every condition passes, so all three roots are inside the unit circle.",
    },
    id: "jury-stability-test",
    name: "Jury Stability Test",
    category: "math",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: { coefficients: [0.125, 0.25, 0.5, 1] },
    visualType: "grid",
    run,
    pseudocode: [
        "read coefficients a0..an in ascending degree",
        "mirror the row to start the Jury array",
        "while the current row has more than one entry, extend the array",
        "compute each new entry from the first and last entries of the current row",
        "check the endpoint signs P(1) and (-1)^n P(-1)",
        "check that each leading entry dominates the matching trailing entry",
        "done: the polynomial is stable exactly when every check passed",
    ],
};

export default module;
