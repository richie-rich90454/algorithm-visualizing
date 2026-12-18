/**
 * goulds-sequence.ts – Gould's Sequence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Gould's sequence gives the number of odd entries in row n of Pascal's
 * triangle: 1, 2, 2, 4, 2, 4, 4, 8, ... A binomial coefficient is odd exactly
 * when its index bits are a submask of n's bits, so the count is 2 raised to
 * the number of 1-bits in n. This module writes each n in binary, counts the
 * ones, and records the power of two.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – each row number is written in binary
 *   Space: O(n) for the result list and the display grid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current row number is YELLOW (comparing).
 *   - Its binary form is PINK (highlight).
 *   - Computed values are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The sequence is a power of two for every n.
 *   - It is the run-length transform of the Thue-Morse sequence.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the row grid.
 *
 * @param limit Largest row number to display.
 * @param values Values computed so far, indexed by row.
 * @param states Optional per-row state overrides.
 * @returns Cell entities in a ten-column grid.
 */
function makeCells(
    limit: number,
    values: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const cols = 10;
    for (let n = 0; n <= limit; n += 1) {
        const row = Math.floor(n / cols);
        const col = n % cols;
        const value = values[n];
        const fallback: EntityState = value === undefined ? "unvisited" : "sorted";
        cells.push({
            id: `cell-${n}`,
            type: "cell",
            label: value === undefined ? "?" : String(value),
            value: value ?? 0,
            state: states.get(n) ?? fallback,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row, col, n },
        });
    }
    return cells;
}

/**
 * The Gould's sequence generator.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const limit =
        typeof task.n === "number" && task.n >= 0 ? Math.min(200, Math.floor(task.n)) : 15;

    const values: number[] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(limit, values),
        edges: [],
        description: `Computing Gould's sequence for rows 0..${limit}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n: 0, values: [] },
    };
    step += 1;

    for (let n = 0; n <= limit; n += 1) {
        const binary = n.toString(2);

        yield {
            stepNumber: step,
            entities: makeCells(limit, values, new Map([[n, "comparing"]])),
            edges: [],
            description: `Row ${n} in binary is ${binary}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { n, binary, values: [...values] },
        };
        step += 1;

        const ones = binary.split("").filter((bit) => bit === "1").length;

        yield {
            stepNumber: step,
            entities: makeCells(limit, values, new Map([[n, "highlight"]])),
            edges: [],
            description: `${binary} has ${ones} one-bit(s).`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { n, ones, values: [...values] },
        };
        step += 1;

        const value = 2 ** ones;

        yield {
            stepNumber: step,
            entities: makeCells(limit, values, new Map([[n, "active"]])),
            edges: [],
            description: `Row ${n} has 2^${ones} = ${value} odd entries.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { n, ones, value, values: [...values] },
        };
        step += 1;

        values.push(value);

        yield {
            stepNumber: step,
            entities: makeCells(limit, values),
            edges: [],
            description: `Recorded a(${n}) = ${value}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { n, ones, value, values: [...values] },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(limit, values),
        edges: [],
        description: `Gould's sequence for rows 0..${limit}: ${values.join(", ")}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { limit, values },
    };
}

/** The Gould's sequence module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Look at a row of Pascal's triangle and count the odd numbers. The answer is always a power of two, and the exponent is the number of 1-bits in the row index written in binary.",
        invariants: [
            "Every recorded value is a power of two.",
            "After row n is processed, values contains a(0) through a(n).",
        ],
        correctness:
            "Lucas's theorem says C(n, k) is odd modulo 2 exactly when every bit of k is at most the corresponding bit of n. Each 1-bit of n can be either present or absent in k independently, so there are 2^popcount(n) valid k, which is exactly the number of odd entries.",
        complexityRationale:
            "Writing n in binary takes O(log n) digits, so the whole scan is O(n log n). The grid stores one entry per row, which is O(n).",
        uses: [
            "Combinatorics of Pascal's triangle mod 2",
            "Generating the Sierpinski triangle pattern",
            "Teaching Lucas's theorem",
        ],
        references: [
            "OEIS A001316: Gould's sequence",
            "Sloane and Plouffe, The Encyclopedia of Integer Sequences, 1995",
        ],
        workedExample:
            "Row 5 of Pascal's triangle is 1, 5, 10, 10, 5, 1, which has four odd entries. Since 5 is 101 in binary with two 1-bits, 2^2 = 4, matching the count.",
    },
    id: "goulds-sequence",
    name: "Gould's Sequence",
    category: "math",
    complexity: { time: "O(n log n)", space: "O(n)" },
    // Covers rows with one, two, three, and four 1-bits.
    defaultInput: { n: 15 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with row 0 and an empty list",
        "take the next row number n and write it in binary",
        "count the 1-bits in that binary form",
        "the row has 2 raised to that count odd entries",
        "append the value to the list",
        "done: return the list",
    ],
};

export default module;
