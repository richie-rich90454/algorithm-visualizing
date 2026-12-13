/**
 * faulhaber-sums.ts – Faulhaber's Formula for Power Sums
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Faulhaber's formula expresses S_p(n) = 1^p + 2^p + ... + n^p as a polynomial
 * in n. Rather than hard-coding the polynomial, this module uses the exact
 * recurrence that follows from telescoping (n+1)^(p+1) - 1:
 *
 *   S_p(n) = ((n+1)^(p+1) - 1 - Σ_{j<p} C(p+1, j) S_j(n)) / (p+1)
 *
 * Because S_0(n) = n is known, each higher power is produced from the lower
 * ones, and the whole family up to p is computed in one pass.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(p²) for all sums up to power p
 *   Space: O(p) for the table of values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The sum being computed is YELLOW (comparing).
 *   - Finished sums are GREEN (sorted).
 *   - Not-yet-computed sums are gray (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every S_p(n) is an integer, though the recurrence divides.
 *   - The p = 1, 2, 3 cases are the familiar triangle, square, and cube sums.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Binomial coefficient C(a, b) for small non-negative arguments.
 *
 * @param a Upper index.
 * @param b Lower index.
 * @returns The coefficient, or zero when out of range.
 */
function binom(a: number, b: number): number {
    if (b < 0 || b > a) return 0;
    let result = 1;
    for (let i = 0; i < b; i += 1) result = (result * (a - i)) / (i + 1);
    return Math.round(result);
}

/**
 * Bar entities for the table of sums, one bar per power.
 *
 * @param values Computed values, or null when not yet known.
 * @param active Index of the sum under computation.
 * @returns Bar entities for the array layout.
 */
function bars(values: Array<number | null>, active: number): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value === null ? "?" : String(value),
        value: value ?? 0,
        state: (index === active
            ? "comparing"
            : value === null
              ? "idle"
              : "sorted") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, power: index, value: value ?? 0 },
    }));
}

/**
 * The Faulhaber generator.
 *
 * @param input `{ p, n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { p?: number; n?: number } | null) ?? {};
    const p = Math.max(0, Math.min(8, Math.trunc(typeof task.p === "number" ? task.p : 3)));
    const n = Math.max(0, Math.min(50, Math.trunc(typeof task.n === "number" ? task.n : 10)));

    const sums: Array<number | null> = new Array<number | null>(p + 1).fill(null);
    let step = 0;

    yield {
        stepNumber: step,
        entities: bars(sums, -1),
        edges: [],
        description: `Compute S_p(${n}) = 1^p + ... + ${n}^p for every p up to ${p}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { p, n },
    };
    step += 1;

    sums[0] = n;
    yield {
        stepNumber: step,
        entities: bars(sums, 0),
        edges: [],
        description: `Base case: S_0(${n}) = ${n}, since every term 1^0 equals one.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { p, n, k: 0, value: n },
    };
    step += 1;

    for (let k = 1; k <= p; k += 1) {
        yield {
            stepNumber: step,
            entities: bars(sums, k),
            edges: [],
            description: `Now compute S_${k} from the ${k} lower sums.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { p, n, k },
        };
        step += 1;

        const power = Math.pow(n + 1, k + 1) - 1;
        yield {
            stepNumber: step,
            entities: bars(sums, k),
            edges: [],
            description: `Telescoping term: (${n}+1)^${k + 1} - 1 = ${power}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { p, n, k, power },
        };
        step += 1;

        let subtract = 0;
        for (let j = 0; j < k; j += 1) subtract += binom(k + 1, j) * (sums[j] ?? 0);
        yield {
            stepNumber: step,
            entities: bars(sums, k),
            edges: [],
            description: `Subtract the earlier sums with binomial weights: ${subtract}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { p, n, k, subtract },
        };
        step += 1;

        const value = Math.round((power - subtract) / (k + 1));
        sums[k] = value;
        yield {
            stepNumber: step,
            entities: bars(sums, k),
            edges: [],
            description: `Divide by ${k + 1}: S_${k}(${n}) = (${power} - ${subtract}) / ${k + 1} = ${value}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { p, n, k, value },
        };
        step += 1;
    }

    const value = sums[p] ?? 0;
    yield {
        stepNumber: step,
        entities: bars(sums, -1),
        edges: [],
        description: `Done: 1^${p} + ... + ${n}^${p} = ${value}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { p, n, value, sums: sums.map((entry) => entry ?? 0) },
    };
}

/** The Faulhaber sums module. */
const module: AlgorithmModule = {
    id: "faulhaber-sums",
    name: "Faulhaber's Power Sums",
    category: "math",
    complexity: { time: "O(p²)", space: "O(p)" },
    defaultInput: { p: 3, n: 10 },
    visualType: "array",
    run,
    pseudocode: [
        "choose the power p and the upper limit n",
        "start with S_0(n) = n",
        "for k from 1 to p:",
        "expand the telescoping term (n+1)^(k+1) - 1",
        "subtract the binomial-weighted earlier sums",
        "divide by k+1 to get S_k(n)",
        "done: report the closed-form sum and its value",
    ],
    education: {
        intuition:
            "Summing powers looks like it needs a different trick for every exponent, but telescoping ties them together. Expanding (n+1)^(k+1) - 1 with the binomial theorem produces every lower power sum, so solving for the top one gives a recurrence. Starting from S_0(n) = n, the recurrence fills in the whole table.",
        invariants: [
            "Before computing S_k, every S_j with j < k already holds its exact value.",
            "The identity (n+1)^(k+1) - 1 = Σ_{j=0}^{k} C(k+1, j) S_j(n) holds after each step.",
            "Each stored value is an integer.",
        ],
        correctness:
            "Telescoping Σ_{i=1}^{n} ((i+1)^(k+1) - i^(k+1)) equals (n+1)^(k+1) - 1 and also equals Σ_{j=0}^{k} C(k+1, j) S_j(n) by the binomial theorem. Solving for S_k gives exactly the recurrence the module evaluates, and induction on k shows that every entry is correct, since S_0 is exact and each later value depends only on earlier exact ones.",
        complexityRationale:
            "Computing S_k performs k binomial-weighted additions, so the total over k = 1..p is about p^2/2 operations. The table of p+1 values is the only storage.",
        uses: [
            "Closed forms for sums of powers in combinatorics",
            "Generating polynomial identities and finite differences",
            "Fast evaluation of repeated sums in analysis",
        ],
        references: [
            "Faulhaber, Academia Algebrae, 1631",
            "Knuth, Johann Faulhaber and Sums of Powers, Mathematics of Computation, 1993",
        ],
        workedExample:
            "For p = 3 and n = 10: S_0 = 10, S_1 = (11² - 1 - 2·10)/2 = 55, S_2 = (11³ - 1 - 3·10 - 3·55)/3 = 385, and S_3 = (11⁴ - 1 - 4·10 - 6·55 - 4·385)/4 = 3025, matching 1 + 8 + ... + 1000.",
    },
};

export default module;
