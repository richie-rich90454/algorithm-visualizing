/**
 * harshad-numbers.ts – Harshad (Niven) Numbers
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Harshad number is an integer divisible by the sum of its decimal digits.
 * For example, 18 has digit sum 9 and 18 = 2 × 9, so it qualifies. This module
 * scans 1 through a limit, computes each digit sum, and records the numbers
 * that divide evenly.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – each number costs one pass over its digits
 *   Space: O(n) for the result list and the display grid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The number being tested is YELLOW (comparing).
 *   - Its digit sum is shown PINK (highlight).
 *   - Confirmed Harshad numbers are GREEN (sorted); rejected ones are BLUE.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every single-digit number is Harshad, since it divides itself.
 *   - The digit sum is the only state needed; no factorization is involved.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build the number grid.
 *
 * @param limit Largest number to display.
 * @param found Numbers already confirmed Harshad.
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
 * The Harshad number scanner generator.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const limit =
        typeof task.n === "number" && task.n >= 1 ? Math.min(500, Math.floor(task.n)) : 36;

    const found = new Set<number>();
    const checked = new Set<number>();
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(limit, found, checked),
        edges: [],
        description: `Scanning 1..${limit} for Harshad numbers.`,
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

        const digitSum = [...String(value)].reduce((sum, digit) => sum + Number(digit), 0);

        yield {
            stepNumber: step,
            entities: makeCells(limit, found, checked, new Map([[value, "highlight"]])),
            edges: [],
            description: `Digit sum of ${value} is ${digitSum}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { count: found.size, value, digitSum },
        };
        step += 1;

        if (value % digitSum === 0) {
            found.add(value);
            yield {
                stepNumber: step,
                entities: makeCells(limit, found, checked),
                edges: [],
                description: `${value} is divisible by ${digitSum} – Harshad number.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { count: found.size, value, digitSum },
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
        description: `Found ${numbers.length} Harshad numbers up to ${limit}: ${numbers.join(", ")}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { count: numbers.length, limit, numbers },
    };
}

/** The Harshad number module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A number is Harshad when its own digit sum divides it. So for each number, add up its digits and check the remainder. Single-digit numbers always pass because their digit sum is themselves.",
        invariants: [
            "Every number before the current one has been classified and is in exactly one of the found or checked sets.",
            "The current digit sum is the sum of the decimal digits of the current number.",
        ],
        correctness:
            "The test value % digitSum == 0 is exactly the definition of a Harshad number, and the loop visits every integer in the range once, so the final list contains precisely the qualifying numbers and nothing else.",
        complexityRationale:
            "Testing a number with d digits costs O(d) work, and d is O(log n), so the full scan is O(n log n). The grid and the result list both hold O(n) entries.",
        uses: [
            "Recreational number theory and digit puzzles",
            "Teaching divisibility and digit decomposition",
            "Generating sequences for OEIS-style catalogs",
        ],
        references: [
            "OEIS A005349: Niven (or Harshad) numbers",
            "Hardy and Wright, An Introduction to the Theory of Numbers",
        ],
        workedExample:
            "For 18 the digit sum is 1 + 8 = 9, and 18 mod 9 = 0, so 18 is Harshad. For 19 the digit sum is 10 and 19 mod 10 = 9, so it is not.",
    },
    id: "harshad-numbers",
    name: "Harshad Numbers",
    category: "math",
    complexity: { time: "O(n log n)", space: "O(n)" },
    // Fills several grid rows and includes both outcomes.
    defaultInput: { n: 36 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the limit and an empty list",
        "take the next number x",
        "add up the digits of x to get s",
        "if x is divisible by s, append x to the list",
        "stop after the limit and return the list",
    ],
};

export default module;
