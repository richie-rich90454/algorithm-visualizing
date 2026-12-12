/**
 * budan-fourier-root-count.ts - Budan-Fourier Root Count
 *
 * Bounds the number of real roots of a polynomial in a half-open interval.
 * The derivative sequence P, P', P'', ..., P^(n) is evaluated at both
 * endpoints, zero values are dropped, and the sign changes are counted.
 * The difference V(a) - V(b) is an upper bound on the root count in (a, b],
 * and it has the same parity as the true count counted with multiplicity.
 *
 * Time:  O(n^2) - building and evaluating n + 1 derivatives of degree at most n.
 * Space: O(n^2) for the derivative coefficients and the display table.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Evaluate an ascending-degree polynomial at x with Horner's rule. */
function polyValue(coefficients: number[], x: number): number {
    let value = 0;
    for (let i = coefficients.length - 1; i >= 0; i -= 1) {
        value = value * x + (coefficients[i] ?? 0);
    }
    return value;
}

/** Formal derivative of an ascending-degree polynomial. */
function derivative(coefficients: number[]): number[] {
    const result = coefficients.slice(1).map((value, index) => value * (index + 1));
    while (result.length > 0 && Math.abs(result[result.length - 1] ?? 0) < 1e-12) result.pop();
    return result.length > 0 ? result : [0];
}

/** True when every coefficient is numerically zero. */
function isZero(coefficients: number[]): boolean {
    return coefficients.every((value) => Math.abs(value) < 1e-12);
}

/** Sign of a value after dropping zeros, or 0 for a numerical zero. */
function signOf(value: number): number {
    if (Math.abs(value) < 1e-12) return 0;
    return value > 0 ? 1 : -1;
}

/** Number of sign changes in a list with zeros removed. */
function variations(values: number[]): number {
    const signs = values.map(signOf).filter((sign) => sign !== 0);
    let count = 0;
    for (let i = 1; i < signs.length; i += 1) {
        if (signs[i] !== signs[i - 1]) count += 1;
    }
    return count;
}

function fmt(value: number): string {
    if (Math.abs(value) < 1e-12) return "0";
    return Number(value.toFixed(4)).toString();
}

/** Build the five-column table: order, value at a, sign at a, value at b, sign at b. */
function makeCells(
    count: number,
    valuesA: (number | null)[],
    valuesB: (number | null)[],
    activeRow: number,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < count; row += 1) {
        const a = valuesA[row] ?? null;
        const b = valuesB[row] ?? null;
        const entries: { label: string; value: number | string; state: EntityState }[] = [
            { label: `P^${row}`, value: row, state: row === activeRow ? "comparing" : "visited" },
            { label: a === null ? "-" : fmt(a), value: a ?? 0, state: row === activeRow && a !== null ? "highlight" : "idle" },
            { label: a === null ? "-" : String(signOf(a)), value: a === null ? 0 : signOf(a), state: "idle" },
            { label: b === null ? "-" : fmt(b), value: b ?? 0, state: row === activeRow && b !== null ? "highlight" : "idle" },
            { label: b === null ? "-" : String(signOf(b)), value: b === null ? 0 : signOf(b), state: "idle" },
        ];
        entries.forEach((entry, col) => {
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: entry.label,
                value: entry.value,
                state: entry.state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        });
    }
    return cells;
}

/** The Budan-Fourier generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { coefficients?: number[]; a?: number; b?: number } | null) ?? {};
    const raw = Array.isArray(task.coefficients)
        ? task.coefficients.filter((value) => typeof value === "number" && Number.isFinite(value))
        : [];
    let coefficients = raw.length >= 1 ? raw.slice(0, 14) : [4, 0, -5, 0, 1];
    while (coefficients.length > 1 && Math.abs(coefficients[coefficients.length - 1] ?? 0) < 1e-12) {
        coefficients = coefficients.slice(0, -1);
    }
    if (isZero(coefficients)) coefficients = [1];
    const a = typeof task.a === "number" && Number.isFinite(task.a) ? task.a : 0;
    let b = typeof task.b === "number" && Number.isFinite(task.b) ? task.b : 3;
    if (b < a) b = a;

    const derivatives: number[][] = [coefficients];
    while (!isZero(derivatives[derivatives.length - 1] ?? [0])) {
        const next = derivative(derivatives[derivatives.length - 1] ?? [0]);
        if (isZero(next)) break;
        derivatives.push(next);
        if (derivatives.length > 15) break;
    }
    const count = derivatives.length;
    const valuesA: (number | null)[] = new Array(count).fill(null);
    const valuesB: (number | null)[] = new Array(count).fill(null);

    const metaBase = {
        degree: coefficients.length - 1,
        a,
        b,
        derivatives: derivatives.map((row) => row.map((value) => Number(value.toFixed(8)))),
    };

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(count, valuesA, valuesB, -1),
        edges: [],
        description: `Polynomial of degree ${coefficients.length - 1} on the interval (${a}, ${b}].`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...metaBase },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(count, valuesA, valuesB, -1),
        edges: [],
        description: `Derivative sequence has ${count} members: P through P^(${count - 1}).`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { ...metaBase },
    };
    step += 1;

    for (let k = 0; k < count; k += 1) {
        valuesA[k] = polyValue(derivatives[k] ?? [0], a);
        yield {
            stepNumber: step,
            entities: makeCells(count, valuesA, valuesB, k),
            edges: [],
            description: `P^${k}(${fmt(a)}) = ${fmt(valuesA[k] ?? 0)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { ...metaBase },
        };
        step += 1;
    }

    const signsA = (valuesA as number[]).map(signOf).filter((sign) => sign !== 0);
    const variationsA = variations(valuesA as number[]);
    yield {
        stepNumber: step,
        entities: makeCells(count, valuesA, valuesB, -1),
        edges: [],
        description: `Signs at a are ${signsA.map((sign) => (sign > 0 ? "+" : "-")).join(" ")} with V(a) = ${variationsA} changes.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { ...metaBase, signsA, variationsA },
    };
    step += 1;

    for (let k = 0; k < count; k += 1) {
        valuesB[k] = polyValue(derivatives[k] ?? [0], b);
        yield {
            stepNumber: step,
            entities: makeCells(count, valuesA, valuesB, k),
            edges: [],
            description: `P^${k}(${fmt(b)}) = ${fmt(valuesB[k] ?? 0)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { ...metaBase, variationsA },
        };
        step += 1;
    }

    const signsB = (valuesB as number[]).map(signOf).filter((sign) => sign !== 0);
    const variationsB = variations(valuesB as number[]);
    yield {
        stepNumber: step,
        entities: makeCells(count, valuesA, valuesB, -1),
        edges: [],
        description: `Signs at b are ${signsB.map((sign) => (sign > 0 ? "+" : "-")).join(" ")} with V(b) = ${variationsB} changes.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...metaBase, signsA, signsB, variationsA, variationsB },
    };
    step += 1;

    const bound = Math.max(0, variationsA - variationsB);
    yield {
        stepNumber: step,
        entities: makeCells(count, valuesA, valuesB, -1),
        edges: [],
        description: `The interval holds at most ${bound} root(s), and the count has parity ${bound % 2}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...metaBase, variationsA, variationsB, bound, parity: bound % 2 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(count, valuesA, valuesB, -1),
        edges: [],
        description: `Done: V(a) - V(b) = ${variationsA} - ${variationsB} = ${bound}, an upper bound with matching parity.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { ...metaBase, variationsA, variationsB, bound, parity: bound % 2 },
    };
}

/** The Budan-Fourier module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A polynomial wiggles as its derivatives change sign. Evaluating the whole derivative sequence at an endpoint and counting sign changes measures how much the polynomial has turned there. Comparing the two endpoints bounds how many real roots can lie between them.",
        invariants: [
            "Zeros are removed before counting, so the variation count is well defined.",
            "Each derivative has degree one less than the one before it.",
            "V(a) - V(b) never decreases below the true root count with multiplicity.",
        ],
        correctness:
            "Budan's theorem states that if V(x) is the number of sign changes in the nonzero values of P, P', ..., P^(n) at x, then the number of roots of P in (a, b] counted with multiplicity is at most V(a) - V(b), and the two numbers differ by an even integer. The proof tracks how many roots a derivative gains as x crosses each root of P, which changes the variation count by exactly one for a simple root and by two for each extra multiplicity. The implementation evaluates every derivative by Horner's rule, drops numerical zeros, and counts adjacent sign disagreements, which is precisely V.",
        complexityRationale:
            "There are n + 1 derivatives with degrees n, n-1, ..., 0, so storing them costs O(n^2). Evaluating one derivative at one point is O(n), and doing this for all derivatives costs O(n^2). The table of displayed values is O(n), but the stored derivative coefficients dominate at O(n^2).",
        uses: [
            "Isolating real roots before a numerical solver",
            "Bounding the number of roots in an interval without computing them",
            "Teaching the relationship between derivatives and root counts",
        ],
        references: [
            "Budan de Boislaurent, Nouvelle méthode pour la résolution des équations numériques, 1807",
            "Fourier, Analyse des équations déterminées, 1831",
            "Basu, Pollack, and Roy, Algorithms in Real Algebraic Geometry, Chapter 2",
        ],
        workedExample:
            "For P(x) = x^4 - 5x^2 + 4 on (0, 3], the derivatives are 4 - 5x^2 + x^4, -10x + 4x^3, -10 + 12x^2, 24x, 24. At 0 the nonzero signs are +, -, +, giving V(0) = 2. At 3 all values are positive, so V(3) = 0. The bound is 2, and the interval really contains the roots 1 and 2.",
    },
    id: "budan-fourier-root-count",
    name: "Budan-Fourier Root Count",
    category: "math",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: { coefficients: [4, 0, -5, 0, 1], a: 0, b: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the coefficients and the endpoints a and b",
        "build the derivative sequence P, P', ..., P^(n)",
        "evaluate every derivative at a and drop zeros",
        "count the sign changes to get V(a)",
        "evaluate every derivative at b and drop zeros",
        "count the sign changes to get V(b)",
        "the root count in (a, b] is at most V(a) - V(b), with the same parity",
        "done: report the bound and its parity",
    ],
};

export default module;
