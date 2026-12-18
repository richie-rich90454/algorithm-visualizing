/**
 * moser-de-bruijn-sequence.ts – Moser-de Bruijn Sequence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Moser-de Bruijn sequence lists the numbers that are sums of distinct
 * powers of 4: 0, 1, 4, 5, 16, 17, 20, 21, 64, ... A number belongs to the
 * sequence exactly when its base-4 representation uses only the digits 0 and 1,
 * because each base-4 digit counts how many copies of that power of 4 are used.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – each number is converted to base 4
 *   Space: O(n) for the result list and the display grid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The number being tested is YELLOW (comparing).
 *   - Its base-4 form is PINK (highlight).
 *   - Recorded numbers are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The sequence is closed under multiplication by 4.
 *   - It has a self-similar structure: the terms below 4^k repeat shifted by
 *     4^k, which is why it appears in paper folding and in the Thue-Morse
 *     sequence's run lengths.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the number grid.
 *
 * @param limit Largest number to display.
 * @param found Numbers already recorded.
 * @param checked Numbers already tested.
 * @param states Optional per-number state overrides.
 * @returns Cell entities in a ten-column grid.
 */
function makeCells(
    limit: number,
    found: Set<number>,
    checked: Set<number>,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const cols = 10;
    for (let value = 0; value <= limit; value += 1) {
        const row = Math.floor(value / cols);
        const col = value % cols;
        const fallback: EntityState = found.has(value)
            ? "sorted"
            : checked.has(value)
              ? "visited"
              : "unvisited";
        cells.push({
            id: `cell-${value}`,
            type: "cell",
            label: String(value),
            value,
            state: states.get(value) ?? fallback,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row, col },
        });
    }
    return cells;
}

/**
 * The Moser-de Bruijn scanner generator.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const limit =
        typeof task.n === "number" && task.n >= 0 ? Math.min(500, Math.floor(task.n)) : 40;

    const found = new Set<number>();
    const checked = new Set<number>();
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(limit, found, checked),
        edges: [],
        description: `Scanning 0..${limit} for sums of distinct powers of 4.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { count: 0, limit },
    };
    step += 1;

    for (let value = 0; value <= limit; value += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(limit, found, checked, new Map([[value, "comparing"]])),
            edges: [],
            description: `Testing ${value}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { count: found.size, value },
        };
        step += 1;

        const base4 = value.toString(4);

        yield {
            stepNumber: step,
            entities: makeCells(limit, found, checked, new Map([[value, "highlight"]])),
            edges: [],
            description: `${value} in base 4 is ${base4}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { count: found.size, value, base4 },
        };
        step += 1;

        const valid = base4.split("").every((digit) => digit === "0" || digit === "1");
        if (valid) {
            found.add(value);
            yield {
                stepNumber: step,
                entities: makeCells(limit, found, checked),
                edges: [],
                description: `${base4} uses only 0 and 1, so ${value} is in the sequence.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { count: found.size, value, base4 },
            };
            step += 1;
        } else {
            checked.add(value);
        }
    }

    const numbers = [...found].sort((a, b) => a - b);
    yield {
        stepNumber: step,
        entities: makeCells(limit, found, checked),
        edges: [],
        description: `Found ${numbers.length} terms up to ${limit}: ${numbers.join(", ")}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { count: numbers.length, limit, numbers },
    };
}

/** The Moser-de Bruijn module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Powers of 4 grow like 1, 4, 16, 64, and each may be used at most once. Writing a number in base 4 shows exactly which powers it uses, so the allowed numbers are those whose base-4 digits are only 0 or 1.",
        invariants: [
            "Every number before the current one has been classified.",
            "A recorded number has a base-4 representation over {0, 1}.",
        ],
        correctness:
            "The value of a base-4 numeral is the sum of each digit times a power of 4. If every digit is 0 or 1, the number is a sum of distinct powers of 4. Conversely, any sum of distinct powers of 4 has each digit equal to the number of times that power appears, which is 0 or 1. The test is therefore exactly the defining property.",
        complexityRationale:
            "Converting a number to base 4 takes O(log n) digits, so testing every number up to n costs O(n log n). The grid and the result list hold O(n) entries.",
        uses: [
            "Constructing space-filling and paper-folding patterns",
            "Teaching base representation and digit restrictions",
            "Analyzing the Thue-Morse sequence",
        ],
        references: [
            "OEIS A003714: Moser-de Bruijn sequence",
            "Allouche and Shallit, Automatic Sequences: Theory, Applications, Generalizations, 2003",
        ],
        workedExample:
            "5 is 11 in base 4, so 5 = 4 + 1 and belongs. 6 is 12 in base 4, which uses a 2, so 6 is not a sum of distinct powers of 4.",
    },
    id: "moser-de-bruijn-sequence",
    name: "Moser-de Bruijn Sequence",
    category: "math",
    complexity: { time: "O(n log n)", space: "O(n)" },
    // Fills four grid rows and includes several accepted and rejected values.
    defaultInput: { n: 40 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the limit and an empty list",
        "take the next number n",
        "write n in base 4",
        "if every base-4 digit is 0 or 1, record n",
        "done: return the list",
    ],
};

export default module;
