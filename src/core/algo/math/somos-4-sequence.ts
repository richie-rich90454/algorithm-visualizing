/**
 * somos-4-sequence.ts - The Somos-4 Sequence.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Somos-4 is a nonlinear recurrence: each new term is a rational expression in
 * the previous four, a(n) = (a(n-1) a(n-3) + a(n-2)^2) / a(n-4). Starting from
 * four ones, the division is always exact and the sequence stays integral,
 * which is a small miracle explained by the Laurent phenomenon. The terms grow
 * quickly, so exact big-integer arithmetic is used throughout.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N) big-integer operations
 *   Space: O(N) big integers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 lists the terms computed so far.
 *   - Rows 1 to 3 show the numerator, the denominator, and the exact quotient.
 *   - The final frame reports the completed sequence.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(id: string, label: string, value: string, row: number, col: number, state: EntityState): VisualEntity {
    return {
        id,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { terms?: number } | null) ?? {};
    const terms = Math.trunc(clamp(typeof task.terms === "number" ? task.terms : 10, 4, 16));

    const a: bigint[] = [1n, 1n, 1n, 1n];
    let numerator: bigint | null = null;
    let denominator: bigint | null = null;
    let quotient: bigint | null = null;
    let step = 0;
    let n = 4;

    const board = (activeRow: number, done = false): VisualEntity[] => {
        const entities = a.map((value, col) =>
            cell(`term-${col}`, `${value}`, `${value}`, 0, col, done ? "sorted" : col === a.length - 1 ? "active" : "idle"),
        );
        const show = (value: bigint | null): string => (value === null ? "-" : `${value}`);
        entities.push(cell("numerator", show(numerator), show(numerator), 1, 0, activeRow === 1 ? "comparing" : "idle"));
        entities.push(cell("denominator", show(denominator), show(denominator), 2, 0, activeRow === 2 ? "comparing" : "idle"));
        entities.push(cell("quotient", show(quotient), show(quotient), 3, 0, activeRow === 3 ? "active" : "idle"));
        return entities;
    };

    const emit = (line: number, description: string, activeRow: number, done = false): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: board(activeRow, done),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                n,
                sequence: a.map((value) => `${value}`),
                numerator: numerator === null ? "-" : `${numerator}`,
                denominator: denominator === null ? "-" : `${denominator}`,
                quotient: quotient === null ? "-" : `${quotient}`,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, "Start with a0 = a1 = a2 = a3 = 1.", 0);

    for (n = 4; n < terms; n += 1) {
        yield emit(1, `Compute term n = ${n} from the previous four terms.`, 0);

        numerator = (a[n - 1] as bigint) * (a[n - 3] as bigint) + (a[n - 2] as bigint) * (a[n - 2] as bigint);
        yield emit(2, `numerator = a${n - 1} * a${n - 3} + a${n - 2}^2 = ${numerator}.`, 1);

        denominator = a[n - 4] as bigint;
        quotient = numerator / denominator;
        yield emit(3, `quotient = ${numerator} / ${denominator} = ${quotient} with no remainder.`, 2);

        a.push(quotient);
        yield emit(4, `Append a${n} = ${quotient}; the sequence now has ${a.length} terms.`, 3);
    }

    yield emit(5, `Stop after N = ${terms} terms.`, 3);

    yield emit(6, `Done: the last term is a${terms - 1} = ${a[a.length - 1]}.`, 3, true);
}

const module: AlgorithmModule = {
    id: "somos-4-sequence",
    name: "Somos-4 Sequence",
    category: "math",
    complexity: { time: "O(N) big-integer operations", space: "O(N)" },
    defaultInput: { terms: 10 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with a0 = a1 = a2 = a3 = 1",
        "for n = 4, 5, ... while fewer than N terms:",
        "numerator = a(n-1) * a(n-3) + a(n-2)^2",
        "quotient = numerator / a(n-4), an exact integer division",
        "append a(n) = quotient",
        "stop after N terms",
        "done: report the Somos-4 sequence",
    ],
    education: {
        intuition:
            "A linear recurrence such as Fibonacci is easy to keep integral because it only adds. Somos-4 divides, yet the starting values one make every quotient come out whole. The reason is the Laurent phenomenon: each term can be written as a polynomial in the initial values divided by a fixed monomial, so the apparent division never creates a fraction. The terms grow roughly exponentially, which is why exact integers are essential.",
        invariants: [
            "Every stored term is a positive integer.",
            "Each new term satisfies a(n) * a(n-4) = a(n-1) * a(n-3) + a(n-2)^2.",
            "The quotient equals the numerator divided by the previous fourth term with zero remainder.",
        ],
        correctness:
            "The recurrence is applied literally to four previously computed values, and big-integer division is exact for the chosen initial conditions. Cross-multiplying the stored quotient reproduces the numerator, so each appended term is the unique value that satisfies the defining relation. Induction on n shows the sequence is the Somos-4 sequence.",
        complexityRationale:
            "There are N - 4 updates, each doing a constant number of big-integer multiplications and one division. The integers have exponentially many bits, so the bit-level cost per term grows with n, but the count of arithmetic operations is linear. Storing every term costs O(N) big integers.",
        uses: [
            "Testing exact arithmetic and the Laurent phenomenon",
            "Cluster algebra examples and integrable systems",
            "Random number generation from nonlinear recurrences",
            "Benchmarking big-integer libraries",
        ],
        references: [
            "Somos, Number Theory and the Density of Primes, 1989",
            "Fomin and Zelevinsky, The Laurent Phenomenon, Advances in Applied Mathematics, 2002",
            "Elkies, On Somos Sequences, 1991",
            "Sloane, OEIS A006720",
        ],
        workedExample:
            "From 1, 1, 1, 1: a4 = (1*1 + 1^2)/1 = 2, a5 = (2*1 + 1^2)/1 = 3, a6 = (3*1 + 2^2)/1 = 7, a7 = (7*2 + 3^2)/1 = 23, and a8 = (23*3 + 7^2)/2 = 59.",
    },
};

export default module;
