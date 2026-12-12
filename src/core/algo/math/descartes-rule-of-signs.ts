/**
 * descartes-rule-of-signs.ts – Descartes' Rule of Signs
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * For a polynomial written with coefficients in descending degree, the number
 * of sign changes between consecutive nonzero coefficients bounds the number
 * of positive real roots: the true count is either that number or less by an
 * even amount. Replacing x by -x flips the signs of the odd-degree terms, and
 * repeating the count bounds the negative real roots. Zero coefficients are
 * skipped because they do not change the sign.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(d) – one pass over the d + 1 coefficients per sign
 *   Space: O(d) for the coefficient display
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Coefficients are bars labeled with their signed values.
 *   - The pair being compared is YELLOW (comparing).
 *   - Coefficients where the sign changed are PINK (swapped).
 *   - The transformed polynomial for -x is BLUE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The bound has the same parity as the actual root count.
 *   - Zero coefficients are ignored, not treated as positive.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build bar entities for a coefficient list.
 *
 * @param coefficients The coefficients, highest degree first.
 * @param states Optional index → state overrides.
 * @returns Bar entities.
 */
function makeBars(
    coefficients: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return coefficients.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, degree: coefficients.length - 1 - index },
    }));
}

/**
 * Count sign changes and report the indices on the right of each change.
 *
 * @param coefficients Coefficients in descending degree, zeros allowed.
 * @returns The number of changes and the indices where they occur.
 */
function signChanges(coefficients: number[]): { count: number; indices: number[] } {
    let count = 0;
    let previous: number | null = null;
    const indices: number[] = [];
    coefficients.forEach((value, index) => {
        if (value === 0) {
            return;
        }
        if (previous !== null && Math.sign(value) !== Math.sign(previous)) {
            count += 1;
            indices.push(index);
        }
        previous = value;
    });
    return { count, indices };
}

/**
 * The Descartes' rule generator.
 *
 * @param input `{ coefficients }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { coefficients?: number[] } | null) ?? {};
    const raw =
        Array.isArray(task.coefficients) && task.coefficients.length > 0
            ? task.coefficients
            : [1, -2, -1, 2];
    const coefficients = raw.filter((value) => typeof value === "number" && Number.isFinite(value));
    const polynomial = coefficients.length > 0 ? coefficients : [0];

    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(polynomial),
        edges: [],
        description: `Polynomial coefficients: ${polynomial.join(", ")}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { degree: polynomial.length - 1 },
    };
    step += 1;

    const positive = signChanges(polynomial);

    // Positive-root pass: compare each neighboring nonzero pair.
    let previousIndex = -1;
    for (let index = 0; index < polynomial.length; index += 1) {
        if (polynomial[index] === 0) {
            continue;
        }
        if (previousIndex >= 0) {
            const states = new Map<number, EntityState>([
                [previousIndex, "comparing"],
                [index, "comparing"],
            ]);
            yield {
                stepNumber: step,
                entities: makeBars(polynomial, states),
                edges: [],
                description: `Compare signs at degrees ${polynomial.length - 1 - previousIndex} and ${polynomial.length - 1 - index}.`,
                codeLineNumber: 1,
                layout: "array",
                meta: { positive: positive.count },
            };
            step += 1;
        }
        previousIndex = index;
    }

    const positiveStates = new Map<number, EntityState>(
        positive.indices.map((index) => [index, "swapped"]),
    );
    yield {
        stepNumber: step,
        entities: makeBars(polynomial, positiveStates),
        edges: [],
        description: `${positive.count} sign change(s): at most ${positive.count} positive real root(s).`,
        codeLineNumber: 2,
        layout: "array",
        meta: { positive: positive.count },
    };
    step += 1;

    // Build P(-x): negate every odd-degree coefficient.
    const negated = polynomial.map((value, index) =>
        (polynomial.length - 1 - index) % 2 === 1 ? -value : value,
    );
    const negatedStates = new Map<number, EntityState>();
    negated.forEach((value, index) => {
        negatedStates.set(index, value !== (polynomial[index] ?? 0) ? "visited" : "idle");
    });
    yield {
        stepNumber: step,
        entities: makeBars(negated, negatedStates),
        edges: [],
        description: `P(-x) coefficients: ${negated.join(", ")}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { degree: polynomial.length - 1 },
    };
    step += 1;

    const negative = signChanges(negated);

    previousIndex = -1;
    for (let index = 0; index < negated.length; index += 1) {
        if (negated[index] === 0) {
            continue;
        }
        if (previousIndex >= 0) {
            const states = new Map<number, EntityState>([
                [previousIndex, "comparing"],
                [index, "comparing"],
            ]);
            yield {
                stepNumber: step,
                entities: makeBars(negated, states),
                edges: [],
                description: `Compare signs at degrees ${negated.length - 1 - previousIndex} and ${negated.length - 1 - index} of P(-x).`,
                codeLineNumber: 1,
                layout: "array",
                meta: { negative: negative.count },
            };
            step += 1;
        }
        previousIndex = index;
    }

    const negativeStates = new Map<number, EntityState>(
        negative.indices.map((index) => [index, "swapped"]),
    );
    yield {
        stepNumber: step,
        entities: makeBars(negated, negativeStates),
        edges: [],
        description: `${negative.count} sign change(s): at most ${negative.count} negative real root(s).`,
        codeLineNumber: 4,
        layout: "array",
        meta: { negative: negative.count },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(polynomial),
        edges: [],
        description: `Descartes bounds – positive: ${positive.count}, negative: ${negative.count}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { positive: positive.count, negative: negative.count },
    };
}

/** The Descartes' rule module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition: "Look at the signs of the coefficients in order. Each time the sign flips, a positive root could be responsible. The number of flips is an upper bound, and the real count differs from it by an even number. Doing the same for P(-x) bounds the negative roots.",
        invariants: [
            "Zero coefficients never contribute a sign change.",
            "The bound and the actual positive root count have the same parity.",
        ],
        correctness: "As x moves from 0 to +infinity, the signs of the terms in a polynomial alternate at most as often as the coefficients do; each positive root forces a sign change, and complex pairs remove changes two at a time. Hence the number of positive roots is the variation count minus an even number. Applying the argument to P(-x) maps negative roots to positive ones.",
        complexityRationale: "The coefficient list is scanned once for each of the two polynomials, and the odd-degree negation is another single pass, so time and space are linear in the degree.",
        uses: [
            "Bounding real roots before numerical solvers run",
            "Deciding how many positive or negative roots a polynomial can have",
            "Teaching polynomial sign structure",
        ],
        references: [
            "Descartes, La Géométrie, 1637",
            "Basu, Pollack, and Roy, Algorithms in Real Algebraic Geometry",
        ],
        workedExample: "For x³ - 2x² - x + 2 the signs are +, -, -, +: two changes, so there are 0 or 2 positive roots. For P(-x) = -x³ - 2x² + x + 2 the signs are -, -, +, +: one change, so exactly one negative root. In fact the roots are 1, 2, and -1.",
    },
    id: "descartes-rule-of-signs",
    name: "Descartes' Rule of Signs",
    category: "math",
    complexity: { time: "O(d)", space: "O(d)" },
    // x^3 - 2x^2 - x + 2 has roots 1, 2, -1: two positive, one negative.
    defaultInput: { coefficients: [1, -2, -1, 2] },
    visualType: "array",
    run,
    pseudocode: [
        "start with coefficients from highest degree to lowest",
        "skip zeros and compare each neighboring pair of signs",
        "count sign changes to bound the positive real roots",
        "form the coefficients of P(-x) by flipping odd-degree terms",
        "count sign changes again to bound the negative real roots",
        "done: report both bounds",
    ],
};

export default module;
