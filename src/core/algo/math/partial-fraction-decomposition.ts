/**
 * partial-fraction-decomposition.ts - Split a proper rational function with
 * distinct linear denominator factors.
 *
 * For P(x)/Q(x) with Q(x) = product of (x - r_i) and distinct roots r_i, the
 * decomposition is the sum of A_i/(x - r_i), where each coefficient is the
 * residue A_i = P(r_i) / Q'(r_i). Because Q'(r_i) equals the product of
 * (r_i - r_j) over the other roots, both the numerator and the derivative are
 * evaluated with plain integer arithmetic and the coefficient is reduced to
 * lowest terms.
 *
 *   Time:  O(k^2) for k roots
 *   Space: O(k)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface PartialFractionInput {
    roots?: number[];
    /** Polynomial coefficients from the constant term upward. */
    numerator?: number[];
}

const DEFAULT_ROOTS = [1, 2, -3];
const DEFAULT_NUMERATOR = [1, 0, 1];

function gcdInt(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x;
}

function reduceFraction(numerator: number, denominator: number): [number, number] {
    if (denominator === 0) return [0, 1];
    const sign = denominator < 0 ? -1 : 1;
    const n = numerator * sign;
    const d = Math.abs(denominator);
    const g = gcdInt(n, d) || 1;
    return [n / g, d / g];
}

/** Horner evaluation of a polynomial stored from the constant term upward. */
function evalPoly(coefficients: number[], x: number): number {
    let value = 0;
    for (let i = coefficients.length - 1; i >= 0; i -= 1) value = value * x + (coefficients[i] ?? 0);
    return value;
}

function polyToString(coefficients: number[]): string {
    const terms: string[] = [];
    for (let i = coefficients.length - 1; i >= 0; i -= 1) {
        const c = coefficients[i] ?? 0;
        if (c === 0) continue;
        const power = i === 0 ? "" : i === 1 ? "x" : `x^${i}`;
        terms.push(`${c}${power ? `*${power}` : ""}`);
    }
    return terms.length === 0 ? "0" : terms.join(" + ");
}

function makeCells(
    items: Array<{ label: string; value: number | string }>,
    states: EntityState[] = [],
): VisualEntity[] {
    return items.map((item, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: item.label,
        value: item.value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: index, col: 0 },
    }));
}

/**
 * The partial fraction generator.
 *
 * @param input `{ roots, numerator }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PartialFractionInput | null) ?? {};

    const roots: number[] = [];
    if (Array.isArray(task.roots)) {
        for (const value of task.roots) {
            if (roots.length >= 6) break;
            if (typeof value === "number" && Number.isInteger(value) && !roots.includes(value)) roots.push(value);
        }
    }
    if (roots.length === 0) roots.push(...DEFAULT_ROOTS);

    const rawNumerator = Array.isArray(task.numerator) ? task.numerator : DEFAULT_NUMERATOR;
    const numerator = rawNumerator
        .filter((value): value is number => typeof value === "number" && Number.isFinite(value))
        .slice(0, roots.length);
    if (numerator.length === 0) numerator.push(...DEFAULT_NUMERATOR.slice(0, roots.length));

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells([
            { label: `P(x) = ${polyToString(numerator)}`, value: polyToString(numerator) },
            { label: `Q(x) = product of (x - r) for r in {${roots.join(", ")}}`, value: roots.join(", ") },
        ]),
        edges: [],
        description: `Decompose ${polyToString(numerator)} over the distinct linear factors of Q.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { roots: [...roots], numerator: [...numerator] },
    };
    step += 1;

    const coefficients: Array<[number, number]> = [];
    for (let i = 0; i < roots.length; i += 1) {
        const r = roots[i] ?? 0;
        const pAtRoot = evalPoly(numerator, r);
        yield {
            stepNumber: step,
            entities: makeCells([
                { label: `r = ${r}`, value: r },
                { label: `P(r) = ${pAtRoot}`, value: pAtRoot },
            ]),
            edges: [],
            description: `Evaluate the numerator at the root ${r}: P(${r}) = ${pAtRoot}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { root: r, pAtRoot },
        };
        step += 1;

        let derivative = 1;
        for (let j = 0; j < roots.length; j += 1) {
            if (j !== i) derivative *= r - (roots[j] ?? 0);
        }
        yield {
            stepNumber: step,
            entities: makeCells([
                { label: `r = ${r}`, value: r },
                { label: `Q'(r) = ${derivative}`, value: derivative },
            ]),
            edges: [],
            description: `The derivative at ${r} is the product of ${r} minus the other roots: ${derivative}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { root: r, derivative },
        };
        step += 1;

        const [num, den] = reduceFraction(pAtRoot, derivative);
        coefficients.push([num, den]);
        yield {
            stepNumber: step,
            entities: makeCells(
                [
                    { label: `A = ${num}/${den}`, value: `${num}/${den}` },
                    { label: `term = (${num}/${den}) / (x - ${r})`, value: `${num}/${den}/(x - ${r})` },
                ],
                ["sorted", "active"],
            ),
            edges: [],
            description: `The coefficient for (x - ${r}) is A = ${num}/${den}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { root: r, coefficient: [num, den] },
        };
        step += 1;
    }

    const decomposition = roots
        .map((r, i) => {
            const [num, den] = coefficients[i] ?? [0, 1];
            return `(${num}/${den}) / (x - ${r})`;
        })
        .join(" + ");
    yield {
        stepNumber: step,
        entities: makeCells(
            coefficients.map(([num, den], i) => ({
                label: `A_${i + 1} = ${num}/${den} at r = ${roots[i] ?? 0}`,
                value: `${num}/${den}`,
            })),
            coefficients.map(() => "sorted" as EntityState),
        ),
        edges: [],
        description: `Done: P(x)/Q(x) = ${decomposition}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { roots: [...roots], coefficients: coefficients.map((pair) => [...pair]), decomposition },
    };
}

/** The partial fraction decomposition module. */
const module: AlgorithmModule = {
    id: "partial-fraction-decomposition",
    name: "Partial Fraction Decomposition",
    category: "math",
    complexity: { time: "O(k^2)", space: "O(k)" },
    defaultInput: { roots: [1, 2, -3], numerator: [1, 0, 1] },
    visualType: "grid",
    run,
    pseudocode: [
        "read the numerator P(x) and the distinct roots r_i of Q(x)",
        "for each root r_i, evaluate P(r_i) with Horner's rule",
        "evaluate Q'(r_i) as the product of (r_i - r_j) over j != i",
        "set A_i = P(r_i) / Q'(r_i) and reduce the fraction",
        "write P(x)/Q(x) = sum of A_i / (x - r_i)",
    ],
    education: {
        intuition:
            "A fraction with a factored denominator can be split into one simple term per factor. Each term is a single number over (x - r), and that number is exactly the value the whole fraction takes when the factor is removed, which is the residue P(r)/Q'(r).",
        invariants: [
            "The roots r_i are distinct, so Q'(r_i) is nonzero for every i.",
            "Each coefficient A_i is stored in lowest terms with a positive denominator.",
            "Multiplying the decomposition by Q(x) reproduces P(x) exactly.",
            "The degree of P is smaller than the number of roots, so the fraction is proper.",
        ],
        correctness:
            "Multiply both sides of P/Q = sum A_i/(x - r_i) by Q(x). The right side becomes sum A_i * product over j != i of (x - r_j), a polynomial of degree k-1. Evaluating at x = r_i kills every term except the i-th, leaving A_i * Q'(r_i), so the identity holds at all roots exactly when A_i = P(r_i)/Q'(r_i). Two polynomials of degree below k that agree at k distinct points are equal, so the decomposition is exact.",
        complexityRationale:
            "There are k roots, and for each one the derivative product touches the other k-1 roots, giving O(k^2) arithmetic operations. Storing the roots and coefficients takes O(k) space.",
        uses: [
            "Integrating rational functions term by term",
            "Computing inverse Laplace transforms",
            "Control theory and signal processing",
        ],
        references: [
            "Apostol, Calculus, volume 1, partial fractions",
            "Bronstein, Symbolic Integration I: Transcendental Functions",
            "Strang, Linear Algebra and Its Applications, residues and poles",
        ],
        workedExample:
            "For P(x) = x^2 + 1 and roots 1, 2, -3: P(1) = 2 and Q'(1) = -4 give A = -1/2; P(2) = 5 and Q'(2) = 5 give A = 1; P(-3) = 10 and Q'(-3) = 20 give A = 1/2. Hence (x^2 + 1)/((x-1)(x-2)(x+3)) = -1/(2(x-1)) + 1/(x-2) + 1/(2(x+3)).",
    },
};

export default module;
