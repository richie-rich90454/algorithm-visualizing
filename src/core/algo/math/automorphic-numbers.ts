/**
 * automorphic-numbers.ts – Automorphic Numbers
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A number is automorphic when its square ends in the number itself. For
 * example, 25² = 625, which ends in 25, and 76² = 5776, which ends in 76. This
 * module squares each number up to a limit and compares the decimal suffix.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – each square is converted to digits for the suffix check
 *   Space: O(n) for the result list and the display grid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The number being tested is YELLOW (comparing).
 *   - Its square is PINK (highlight).
 *   - Confirmed automorphic numbers are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every number ending in 0, 1, 5, or 6 has a square with the same last
 *     digit, so those endings are necessary but not sufficient.
 *   - The suffix test is a simple string comparison.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the number grid.
 *
 * @param limit Largest number to display.
 * @param found Numbers already confirmed automorphic.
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
    for (let value = 1; value <= limit; value += 1) {
        const row = Math.floor((value - 1) / cols);
        const col = (value - 1) % cols;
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
 * The automorphic number scanner generator.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const limit = typeof task.n === "number" && task.n >= 1 ? Math.floor(task.n) : 50;

    const found = new Set<number>();
    const checked = new Set<number>();
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(limit, found, checked),
        edges: [],
        description: `Scanning 1..${limit} for automorphic numbers.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { count: 0, limit },
    };
    step += 1;

    for (let value = 1; value <= limit; value += 1) {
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

        const square = value * value;

        yield {
            stepNumber: step,
            entities: makeCells(limit, found, checked, new Map([[value, "highlight"]])),
            edges: [],
            description: `${value}² = ${square}; check whether it ends in ${value}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { count: found.size, value, square },
        };
        step += 1;

        const matches = String(square).endsWith(String(value));

        yield {
            stepNumber: step,
            entities: makeCells(limit, found, checked, new Map([[value, matches ? "sorted" : "comparing"]])),
            edges: [],
            description: matches
                ? `${square} ends with ${value}.`
                : `${square} does not end with ${value}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { count: found.size, value, square },
        };
        step += 1;

        if (matches) {
            found.add(value);
            yield {
                stepNumber: step,
                entities: makeCells(limit, found, checked),
                edges: [],
                description: `${value} is automorphic.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { count: found.size, value, square },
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
        description: `Found ${numbers.length} automorphic numbers up to ${limit}: ${numbers.join(", ")}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { count: numbers.length, limit, numbers },
    };
}

/** The automorphic number module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition: "Square the number and look at its last digits. If they spell the original number, it is automorphic. The check is a suffix comparison, so no factorization or modular arithmetic is required.",
        invariants: [
            "Every number before the current one has been classified.",
            "The suffix test compares exactly the decimal representation of n with the tail of n squared.",
        ],
        correctness: "String(n²).endsWith(String(n)) is true exactly when n² ≡ n modulo 10^d, where d is the number of digits of n – the definition of an automorphic number. The loop visits each value once, so the collected list is exact.",
        complexityRationale: "Squaring is constant-time for machine integers, while converting the square to digits costs O(log n); summed over n values this is O(n log n). The grid and list are O(n).",
        uses: [
            "Recreational number theory",
            "Teaching suffix and modular reasoning",
            "Generating sequences for OEIS-style catalogs",
        ],
        references: [
            "OEIS A003226: Automorphic numbers",
            "Hardy and Wright, An Introduction to the Theory of Numbers",
        ],
        workedExample: "For 25, 25² = 625 and the last two digits are 25, so 25 is automorphic. For 24, 24² = 576, whose last two digits are 76, so 24 is not.",
    },
    id: "automorphic-numbers",
    name: "Automorphic Numbers",
    category: "math",
    complexity: { time: "O(n log n)", space: "O(n)" },
    // Small enough to fill a few grid rows; includes 1, 5, 6, 25.
    defaultInput: { n: 50 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the limit and an empty list",
        "take the next number n",
        "compute n squared",
        "check whether the decimal form of n squared ends with n",
        "if it does, record n as automorphic",
        "done: return the list",
    ],
};

export default module;
