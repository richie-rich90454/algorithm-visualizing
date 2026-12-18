/**
 * franel-numbers.ts - Franel Numbers
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Franel numbers are
 *
 *   F[n] = sum over k of C(n, k)^3
 *
 * and count triples of lattice paths with a shared endpoint structure. They are
 * also one of the Apery-like sequences that appear in irrationality proofs.
 * Instead of evaluating the sum for every n, the module uses the three-term
 * recurrence
 *
 *   (n+1)^2 F[n+1] = (7n^2 + 7n + 2) F[n] + 8n^2 F[n-1]
 *
 * which is a one-dimensional DP over the sequence.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two source terms F[k] and F[k-1] are BLUE (active).
 *   - The term being written, F[k+1], is YELLOW (comparing).
 *   - The finished prefix is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - F[0] = 1, F[1] = 2, and F[n] grows roughly like (1 + sqrt 2)^(2n).
 *   - Every quotient in the recurrence is an exact integer.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function makeCells(
    values: number[],
    filled: number,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return values.map((value, col) => ({
        id: `cell-0-${col}`,
        type: "cell" as const,
        label: col < filled ? String(value) : "\u00b7",
        value,
        state: states.get(col) ?? (col < filled ? "idle" : "unvisited"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const requested = Number.isFinite(task.n) ? Math.floor(task.n as number) : 8;
    const n = Math.max(0, Math.min(requested, 16));
    const values = new Array<number>(n + 1).fill(0);
    values[0] = 1;
    if (n >= 1) values[1] = 2;
    let step = 0;

    const frame = (
        line: number,
        filled: number,
        states: Map<number, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(values, filled, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    const initialStates = new Map<number, EntityState>([[0, "sorted"]]);
    if (n >= 1) initialStates.set(1, "sorted");
    yield frame(
        0,
        Math.min(2, n + 1),
        initialStates,
        `Set up F[0] = 1 and F[1] = 2; these are the first two Franel numbers.`,
        { n },
    );

    for (let k = 1; k < n; k += 1) {
        yield frame(
            1,
            k + 1,
            new Map([[k, "active"]]),
            `Extend the sequence at k = ${k} using F[${k}] and F[${k - 1}].`,
            { k },
        );

        const coefficientA = 7 * k * k + 7 * k + 2;
        const coefficientB = 8 * k * k;
        const numerator = coefficientA * (values[k] ?? 0) + coefficientB * (values[k - 1] ?? 0);

        yield frame(
            2,
            k + 1,
            new Map([
                [k, "active"],
                [k - 1, "active"],
                [k + 1, "comparing"],
            ]),
            `Numerator: (7*${k}^2 + 7*${k} + 2) * ${values[k]} + 8*${k}^2 * ${values[k - 1]} = ${numerator}.`,
            { k, numerator, coefficientA, coefficientB },
        );

        const denominator = (k + 1) * (k + 1);
        yield frame(
            3,
            k + 1,
            new Map([[k + 1, "comparing"]]),
            `Denominator: (k + 1)^2 = ${k + 1}^2 = ${denominator}.`,
            { k, denominator },
        );

        values[k + 1] = numerator / denominator;
        yield frame(
            4,
            k + 2,
            new Map([[k + 1, "sorted"]]),
            `F[${k + 1}] = ${numerator} / ${denominator} = ${values[k + 1]}.`,
            { k, value: values[k + 1] ?? 0 },
        );
    }

    yield frame(
        5,
        n + 1,
        new Map(values.map((_, index) => [index, "sorted"] as [number, EntityState])),
        `Done: F[${n}] = ${values[n]}, the ${n}-th Franel number.`,
        { answer: values[n] ?? 0, sequence: [...values] },
    );
}

const module: AlgorithmModule = {
    id: "franel-numbers",
    name: "Franel Numbers",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { n: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up F[0] <- 1 and F[1] <- 2 as the first Franel numbers",
        "for k <- 1 to n-1: extend the sequence by one term",
        "numerator <- (7k^2 + 7k + 2) * F[k] + 8k^2 * F[k-1]",
        "denominator <- (k + 1)^2",
        "F[k+1] <- numerator / denominator",
        "done: F[n] is the n-th Franel number",
    ],
    education: {
        intuition:
            "The Franel number F[n] adds up the cubes of one row of Pascal's triangle. Adjacent rows are tightly coupled, so the whole sequence satisfies a short recurrence with polynomial coefficients. Keeping only the last two values turns that recurrence into a one-dimensional DP: each new term is a fixed combination of the previous two divided by a square.",
        invariants: [
            "F[k] equals the sum of the cubes of row k of Pascal's triangle.",
            "The numerator is divisible by (k+1)^2 at every step.",
            "Only F[k] and F[k-1] are needed to produce F[k+1].",
        ],
        correctness:
            "The recurrence follows from applying Zeilberger's creative telescoping to the summand C(n,k)^3: the sum is a hypergeometric term in n whose certificate yields the three-term relation. Since F[0] and F[1] are correct base cases and each step applies an exact identity, induction on n shows the computed F[n] equals the defining binomial sum.",
        complexityRationale:
            "Each of the n-1 steps performs a constant number of multiplications and one exact division, so the running time is linear. The array of n+1 values costs O(n) space, which drops to O(1) if only the last two terms are kept.",
        uses: [
            "Integer-relation searches for Apery-like sequences",
            "Testing symbolic summation and creative telescoping",
            "A compact example of a P-recursive sequence",
        ],
        references: [
            "Franel, 'Les suites de Farey et le probleme des nombres premiers', 1924",
            "Zeilberger, 'The method of creative telescoping', Journal of Symbolic Computation, 1991",
        ],
        workedExample:
            "Starting from F[0] = 1 and F[1] = 2, at k = 1 the numerator is 16 * 2 + 8 * 1 = 40 and the denominator is 4, giving F[2] = 10. At k = 2 the numerator is 44 * 10 + 32 * 2 = 504 over 9, giving F[3] = 56. The direct sums are 1^3 + 1^3 = 2 for n = 1 and 1 + 8 + 1 = 10 for n = 2, matching the recurrence.",
    },
};

export default module;
