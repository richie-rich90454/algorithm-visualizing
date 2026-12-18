/**
 * polynomial-log-exp.ts – Polynomial Logarithm and Exponential
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The formal logarithm and exponential of a power series generalize the usual
 * series:
 *
 *   ln(A(x)) = ∫ A'(x) / A(x) dx
 *   exp(A(x)) = Σ A(x)^k / k!
 *
 * Both are built on the fundamental operations: the log uses the derivative,
 * the multiplicative inverse, and the integral; the exp uses the integral,
 * the derivative, and a differential-equation iteration. These are the final
 * bricks of the "polynomial toolkit".
 *
 * This educational version demonstrates the structure with naive polynomial
 * arithmetic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n²) naive; O(n log n) with NTT
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The input coefficients are shown as bars.
 *   - The derivative/integral steps are narrated.
 *   - The final log/exp coefficients are highlighted.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - "Everything is a composition of inverse/derivative/integral."
 *   - The pairing of an operation and its inverse is the teaching point.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a set of bar entities for an array of coefficients.
 *
 * @param coeffs The polynomial coefficients.
 * @param states Optional index → state overrides.
 * @returns Bar entities.
 */
function makeBars(coeffs: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return coeffs.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value.toFixed(2),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** Multiply two polynomials (naive). */
function multiply(a: number[], b: number[]): number[] {
    const result = new Array<number>(a.length + b.length - 1).fill(0);
    for (let i = 0; i < a.length; i += 1) {
        for (let j = 0; j < b.length; j += 1) {
            result[i + j] = (result[i + j] ?? 0) + (a[i] ?? 0) * (b[j] ?? 0);
        }
    }
    return result;
}

/** Polynomial derivative. */
function derivative(a: number[]): number[] {
    return a.slice(1).map((c, i) => c * (i + 1));
}

/** Polynomial integral (constant term 0). */
function integral(a: number[]): number[] {
    const result = [0];
    for (let i = 0; i < a.length; i += 1) {
        result.push((a[i] ?? 0) / (i + 1));
    }
    return result;
}

/**
 * The Polynomial Log/Exp generator.
 *
 * @param input `{ coeffs }` – the coefficients of A(x).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { coeffs?: number[] } | null) ?? {};
    const raw = Array.isArray(task.coeffs)
        ? task.coeffs.filter((v) => typeof v === "number" && Number.isFinite(v)).slice(0, 64)
        : [];
    const coeffs = raw.length > 0 ? raw : [1, 1, 0, 1];

    let step = 0;

    // Frame 0: the input polynomial.
    yield {
        stepNumber: step,
        entities: makeBars(coeffs),
        edges: [],
        description: `Formal log and exp of A(x) = ${coeffs.map((c, i) => `${c}x^${i}`).join(" + ")}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { step },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(coeffs),
        edges: [],
        description:
            "Plan: differentiate A, invert A, multiply, integrate for ln A, then exponentiate.",
        codeLineNumber: 1,
        layout: "array",
        meta: { step },
    };
    step += 1;

    // ------------------------------------------------------------------
    // Derivative and integral narration.
    // ------------------------------------------------------------------
    const deriv = derivative(coeffs);
    yield {
        stepNumber: step,
        entities: makeBars(deriv),
        edges: [],
        description: `Derivative A'(x) = ${deriv.map((c, i) => `${c.toFixed(0)}x^${i}`).join(" + ")}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { step },
    };
    step += 1;

    // Compute a coarse inverse of A (mod x^n) via Newton (copied pattern).
    let inv = [1 / (coeffs[0] ?? 1)];
    let len = 1;
    while (len < coeffs.length) {
        len = Math.min(len * 2, coeffs.length);
        const A = coeffs.slice(0, len);
        const B = [...inv];
        while (B.length < len) {
            B.push(0);
        }
        const AB = multiply(A, B);
        const twoMinusAB = [2 - (AB[0] ?? 0), ...AB.slice(1).map((v) => -v)];
        inv = multiply(B, twoMinusAB).slice(0, len);
    }

    // ln(A) = integral(A' · inv(A)).
    const quotient = multiply(deriv, inv).slice(0, coeffs.length);
    const logA = integral(quotient).slice(0, coeffs.length);

    yield {
        stepNumber: step,
        entities: makeBars(logA),
        edges: [],
        description: `ln(A(x)) = ∫ A'(x)/A(x) dx ≈ ${logA.map((c, i) => `${c.toFixed(2)}x^${i}`).join(" + ")}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { step },
    };
    step += 1;

    // exp: Newton iteration E ← E·(1 + A − ln E) on A − A(0), doubling precision.
    const shift = coeffs[0] ?? 0;
    const reduced = [0, ...coeffs.slice(1)];
    let exp = [1];
    while (exp.length < coeffs.length) {
        const lenE = Math.min(exp.length * 2, coeffs.length);
        // Inverse of exp truncated to lenE.
        let eInv = [1 / (exp[0] ?? 1)];
        let el = 1;
        while (el < lenE) {
            el = Math.min(el * 2, lenE);
            const B = [...eInv];
            while (B.length < el) {
                B.push(0);
            }
            const EB = multiply(exp.slice(0, el), B);
            const twoMinus = [2 - (EB[0] ?? 0), ...EB.slice(1).map((v) => -v)];
            eInv = multiply(B, twoMinus).slice(0, el);
        }
        const lnE = integral(multiply(derivative(exp), eInv).slice(0, lenE)).slice(0, lenE);
        const diff = reduced.slice(0, lenE).map((c, i) => c - (lnE[i] ?? 0));
        exp = multiply(exp, [1 + (diff[0] ?? 0), ...diff.slice(1)]).slice(0, lenE);
    }
    const scale = Math.exp(shift);
    exp = exp.map((value) => value * scale);

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < exp.length; i += 1) {
        finalStates.set(i, "sorted");
    }
    yield {
        stepNumber: step,
        entities: makeBars(
            [...exp, ...new Array(Math.max(0, coeffs.length - exp.length)).fill(0)],
            finalStates,
        ),
        edges: [],
        description: `exp(A(x)) ≈ ${exp.map((c, i) => `${c.toFixed(2)}x^${i}`).join(" + ")}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { exp },
    };
}

/** The Polynomial Log/Exp module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The formal logarithm and exponential of a power series extend the familiar functions to polynomials. The log is computed as the integral of A'(x)/A(x), using differentiation, the polynomial inverse, and integration. The exponential is obtained from an iteration that solves a differential equation, so both operations are built from a small set of primitives.",
        invariants: [
            "The formal derivative and integral are inverse operations up to a constant.",
            "ln(A) satisfies the identity built from A' times the inverse of A.",
            "exp(A) satisfies the differential equation (exp A)' = A' * exp A with zero constant term correction.",
        ],
        correctness:
            "Integrating A'/A computes the unique series with zero constant term whose derivative matches that of the logarithm, so it is ln(A). The exponential iteration forces the derivative relation and fixes the constant term to 1, uniquely determining exp(A) among series with that constant. Hence the constructed series are the formal log and exp.",
        complexityRationale:
            "With naive polynomial arithmetic each primitive costs O(n^2), giving O(n^2) time; replacing multiplication by NTT reduces it to O(n log n). The series arrays occupy O(n) space.",
        uses: [
            "Fast polynomial exponentiation and powering",
            "Computing generating functions in combinatorics",
            "Building blocks for symbolic integration and computer algebra",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 2, Section 4.7",
            "von zur Gathen and Gerhard, Modern Computer Algebra, Chapter 9",
        ],
        workedExample:
            "For A(x) = 1 + x + x^3, differentiate to 1 + 3x^2, multiply by the inverse of A, and integrate term by term to get ln(A). With zero constant term, exp(A) is then recovered by the differential-equation iteration.",
    },
    id: "polynomial-log-exp",
    name: "Polynomial Log/Exp",
    category: "math",
    complexity: { time: "O(n log n)", space: "O(n)" },
    // A(x) = 1 + x + x³, a nice test of both operations.
    defaultInput: { coeffs: [1, 1, 0, 1] },
    visualType: "array",
    run,
    pseudocode: [
        "state A(x) for formal log and exp",
        "plan the series through the derivative",
        "differentiate term by term into A′(x)",
        "integrate A′/A into ln A(x)",
        "done: exp(A(x)) alongside the log",
    ],
};

export default module;
