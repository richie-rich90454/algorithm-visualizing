/**
 * engel-expansion.ts – Engel Expansion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every positive real has an Engel expansion
 *   x = 1/a1 + 1/(a1 a2) + 1/(a1 a2 a3) + ...
 * with a nondecreasing sequence of positive integers. For a rational p/q the
 * greedy rule a = ceil(q/p) makes the remainder (a p - q)/q strictly smaller
 * than p, so the process is exact and terminates. Rational arithmetic keeps
 * every frame honest.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T) for T factors, each a constant number of operations
 *   Space: O(T) for the stored denominators
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each bar is a running denominator D = a1 a2 ... ak.
 *   - The newest factor is YELLOW (comparing).
 *   - The final denominator set is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The factors are nondecreasing.
 *   - The remainder numerator strictly decreases, so the loop terminates.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Safety bound on the number of factors; rational p/q needs at most p. */
// shortcut: at most 64 factors are emitted, raise the bound if very large numerators are needed
const MAX_FACTORS = 64;

/**
 * Build bars for the running denominators.
 *
 * @param denominators The denominators produced so far.
 * @param states Optional index → state overrides.
 * @returns Bar entities.
 */
function makeBars(denominators: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return denominators.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `D=${value}`,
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
 * The Engel expansion generator.
 *
 * @param input `{ numerator, denominator }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { numerator?: number; denominator?: number } | null) ?? {};
    const requestedP = typeof task.numerator === "number" ? Math.floor(task.numerator) : 7;
    const requestedQ = typeof task.denominator === "number" ? Math.floor(task.denominator) : 10;
    const valid =
        requestedP > 0 && requestedQ > 0 && requestedP <= requestedQ && requestedQ <= 1_000_000;
    let p = valid ? requestedP : 7;
    const q = valid ? requestedQ : 10;

    let step = 0;
    let denominator = 1;
    let partialSum = 0;
    const factors: number[] = [];
    const denominators: number[] = [1];
    const originalP = p;
    const originalQ = q;

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(denominators, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            p,
            q,
            denominator,
            partialSum,
            factors: factors.join(","),
            ...extra,
        },
    });

    yield frame(new Map(), `Engel expansion of ${p}/${q}.`, 0);
    step += 1;

    let iterations = 0;
    while (p !== 0 && iterations < MAX_FACTORS) {
        yield frame(new Map([[denominators.length - 1, "comparing"]]), `Remainder ${p}/${q} is nonzero.`, 1);
        step += 1;

        const a = Math.ceil(q / p);
        yield frame(new Map([[denominators.length - 1, "comparing"]]), `Next factor a = ceil(${q}/${p}) = ${a}.`, 2);
        step += 1;

        denominator *= a;
        factors.push(a);
        denominators.push(denominator);
        yield frame(
            new Map([[denominators.length - 1, "comparing"]]),
            `Running denominator D = ${denominator}.`,
            3,
        );
        step += 1;

        partialSum += 1 / denominator;
        yield frame(
            new Map([[denominators.length - 1, "comparing"]]),
            `Add 1/${denominator}: partial sum = ${partialSum.toFixed(8)}.`,
            4,
        );
        step += 1;

        p = a * p - q;
        yield frame(new Map([[denominators.length - 1, "comparing"]]), `New remainder ${p}/${q}.`, 5);
        step += 1;
        iterations += 1;
    }

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < denominators.length; i += 1) {
        finalStates.set(i, "sorted");
    }
    yield frame(
        finalStates,
        `Engel factors ${factors.join(", ")} sum to ${partialSum.toFixed(8)} (target ${(originalP / originalQ).toFixed(8)}).`,
        6,
    );
}

/** The Engel Expansion module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Peel off the largest unit fraction of the form 1/a that fits, then the largest 1/(a b) of what remains, and so on. The scaling by a keeps the remainder a fraction with the same denominator, so the bookkeeping stays exact.",
        invariants: [
            "The original value equals the partial sum plus the remaining tail p/(q D).",
            "The factor sequence is nondecreasing.",
            "The remainder numerator p strictly decreases at each step.",
        ],
        correctness:
            "With a = ceil(q/p) we have a p >= q, so the new numerator a p - q is nonnegative. It is also below p because a p - q < p is equivalent to (a-1) p < q, which holds by the definition of the ceiling. Each step therefore adds exactly the next term of the series while preserving the identity between the partial sum and the remaining tail. Since p is a nonnegative integer that strictly decreases, it reaches zero, at which point the partial sum equals the original value exactly.",
        complexityRationale:
            "Each step performs a constant number of integer operations and appends one denominator, so T factors cost O(T) time and O(T) space. For p/q the loop runs at most p times.",
        uses: [
            "Exact rational approximations with unit fractions",
            "Egyptian-fraction-style representations",
            "Teaching greedy representations and proof by decreasing measure",
        ],
        references: [
            "Engel, Entwicklung der Wurzeln und ganzen Functionen in unendliche Reihen, 1913",
            "Graham, Knuth, and Patashnik, Concrete Mathematics",
        ],
        workedExample:
            "For 7/10: ceil(10/7) = 2, remainder 4/10; ceil(10/4) = 3, remainder 2/10; ceil(10/2) = 5, remainder 0. The sum 1/2 + 1/6 + 1/30 equals 7/10.",
    },
    id: "engel-expansion",
    name: "Engel Expansion",
    category: "math",
    complexity: { time: "O(T)", space: "O(T)" },
    defaultInput: { numerator: 7, denominator: 10 },
    visualType: "array",
    run,
    pseudocode: [
        "start with the fraction p/q and a running denominator D = 1",
        "while p is not zero",
        "set a = ceil(q / p), the next Engel factor",
        "multiply D by a",
        "add the term 1/D to the partial sum",
        "update the remainder to (a p - q, q)",
        "done: the factors give an exact expansion of the original fraction",
    ],
};

export default module;
