/**
 * graeffe-root-squaring.ts - Graeffe's Root-Squaring Method.
 *
 * Each pass replaces P(x) by the polynomial whose roots are the squares of the
 * roots of P. After k passes every root has been raised to the power 2^k, so
 * the largest root dominates the coefficient ratios and the root magnitudes
 * can be read off one at a time.
 *
 *   Time:  O(passes * n^2)
 *   Space: O(n)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Coefficients of (x - 2)(x - 3) in ascending order. */
const DEFAULT_COEFFS = [6, -5, 1];
const DEFAULT_PASSES = 4;

/** Schoolbook polynomial product. */
function multiply(a: number[], b: number[]): number[] {
    const out = new Array<number>(a.length + b.length - 1).fill(0);
    for (let i = 0; i < a.length; i += 1) {
        for (let j = 0; j < b.length; j += 1) {
            out[i + j] = (out[i + j] ?? 0) + (a[i] ?? 0) * (b[j] ?? 0);
        }
    }
    return out;
}

/** Build one bar per coefficient. */
function bars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: Number.isInteger(value) ? String(value) : value.toFixed(4),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * Estimate the root magnitudes from neighboring coefficient ratios.
 *
 * @param poly Ascending coefficients whose roots have already been raised to 2^power.
 * @param power Number of squaring passes applied so far.
 */
function magnitudes(poly: number[], power: number): number[] {
    const degree = poly.length - 1;
    const out: number[] = [];
    for (let k = 1; k <= degree; k += 1) {
        const ratio = Math.abs((poly[degree - k] ?? 0) / (poly[degree - k + 1] ?? 1));
        out.push(Math.pow(ratio, 1 / Math.pow(2, power)));
    }
    out.sort((a, b) => b - a);
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { coefficients?: number[]; passes?: number } | null) ?? {};
    let coeffs = Array.isArray(task.coefficients)
        ? task.coefficients
              .filter((value) => typeof value === "number" && Number.isFinite(value))
              .slice(0, 8)
        : DEFAULT_COEFFS.slice();
    while (coeffs.length > 1 && Math.abs(coeffs[coeffs.length - 1] ?? 0) < 1e-12) coeffs.pop();
    if (coeffs.length < 2) coeffs = DEFAULT_COEFFS.slice();
    const passes = Math.max(
        1,
        Math.min(5, typeof task.passes === "number" ? Math.trunc(task.passes) : DEFAULT_PASSES),
    );
    const degree = coeffs.length - 1;
    let step = 0;

    yield {
        stepNumber: step,
        entities: bars(coeffs),
        edges: [],
        description: `Start with the degree ${degree} polynomial and no squaring passes yet.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { pass: 0, degree, coefficients: coeffs.slice(), magnitudes: magnitudes(coeffs, 0) },
    };
    step += 1;

    for (let pass = 1; pass <= passes; pass += 1) {
        yield {
            stepNumber: step,
            entities: bars(coeffs, new Map(coeffs.map((_value, index) => [index, "comparing" as EntityState]))),
            edges: [],
            description: `Pass ${pass} of ${passes}: square every root of the current polynomial.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { pass, degree, coefficients: coeffs.slice() },
        };
        step += 1;

        const negated = coeffs.map((value, index) => (index % 2 === 0 ? value : -value));
        const product = multiply(coeffs, negated);
        yield {
            stepNumber: step,
            entities: bars(product),
            edges: [],
            description: "Form P(x) * P(-x); every odd power cancels, leaving only even terms.",
            codeLineNumber: 2,
            layout: "array",
            meta: { pass, degree, product: product.slice() },
        };
        step += 1;

        const sign = degree % 2 === 0 ? 1 : -1;
        const squared: number[] = [];
        for (let m = 0; m <= degree; m += 1) squared.push(sign * (product[2 * m] ?? 0));
        coeffs = squared;
        yield {
            stepNumber: step,
            entities: bars(coeffs, new Map(coeffs.map((_value, index) => [index, "sorted" as EntityState]))),
            edges: [],
            description: "Keep the even powers with alternating signs: the new roots are the old roots squared.",
            codeLineNumber: 3,
            layout: "array",
            meta: { pass, degree, coefficients: coeffs.slice() },
        };
        step += 1;

        const estimate = magnitudes(coeffs, pass);
        yield {
            stepNumber: step,
            entities: bars(coeffs),
            edges: [],
            description: `Root magnitudes after ${pass} pass(es): ${estimate.map((value) => value.toFixed(4)).join(", ")}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { pass, degree, coefficients: coeffs.slice(), magnitudes: estimate },
        };
        step += 1;
    }

    const final = magnitudes(coeffs, passes);
    yield {
        stepNumber: step,
        entities: bars(coeffs, new Map(coeffs.map((_value, index) => [index, "sorted" as EntityState]))),
        edges: [],
        description: `Done: estimated root magnitudes ${final.map((value) => value.toFixed(4)).join(", ")}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { pass: passes, degree, coefficients: coeffs.slice(), magnitudes: final },
    };
}

/** Graeffe's root-squaring module. */
const module: AlgorithmModule = {
    id: "graeffe-root-squaring",
    name: "Graeffe Root Squaring",
    category: "math",
    complexity: { time: "O(p n^2)", space: "O(n)" },
    defaultInput: { coefficients: DEFAULT_COEFFS, passes: DEFAULT_PASSES },
    visualType: "array",
    run,
    pseudocode: [
        "copy the coefficients and set the pass counter to one",
        "repeat while passes remain and the degree is at least one",
        "form the product P(x) * P(-x), which has only even powers",
        "keep the even powers with alternating signs to square every root",
        "estimate each root magnitude from neighboring coefficient ratios",
        "done: report the magnitude estimates",
    ],
    education: {
        intuition:
            "Squaring every root exaggerates their differences: a root of size 3 becomes 9, then 81, while a root of size 2 lags far behind. After a few passes each coefficient ratio is dominated by a single root, so the magnitudes peel off from the top like layers of an onion.",
        invariants: [
            "After k passes the current polynomial has roots r_i raised to the power 2^k.",
            "The leading coefficient stays positive, being the square of the previous leading coefficient.",
            "The product of all root magnitudes equals the constant over the leading coefficient.",
        ],
        correctness:
            "Write P(x) = a_n * prod(x - r_i). Then P(x)P(-x) = (-1)^n a_n^2 * prod(x^2 - r_i^2), which contains only even powers. Substituting y = x^2 gives a polynomial with roots r_i^2 and leading coefficient a_n^2. Repeating the same identity k times yields roots r_i^(2^k), so for distinct magnitudes the coefficient b_{d-j} is dominated by the product of the j largest squared roots and the ratio b_{d-j}/b_{d-j+1} converges to the next magnitude.",
        complexityRationale:
            "Each pass multiplies two polynomials of degree n in O(n^2) arithmetic and scans the coefficients once, so p passes cost O(p n^2). Only the current coefficient array is stored, so space is O(n).",
        uses: [
            "Finding the moduli of polynomial roots without complex arithmetic",
            "Preconditioning root finders and checking their results",
            "Classical numerical analysis and hand computation",
        ],
        references: [
            "Hildebrand, Introduction to Numerical Analysis, Section 9.5",
            "Householder, The Numerical Treatment of a Single Nonlinear Equation",
        ],
        workedExample:
            "For P(x) = x^2 - 5x + 6 with roots 2 and 3, one pass gives y^2 - 13y + 36 with roots 4 and 9. A second pass gives y^2 - 97y + 1296 with roots 16 and 81, and the ratio 97/1 already estimates the largest root as 9.85, approaching 9.",
    },
};

export default module;
