/**
 * refactorable-numbers.ts – Refactorable Numbers
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A number is refactorable when its divisor count divides the number itself.
 * The first few are 1, 2, 8, 9, 12, 18, 24, 36, 40, 56, 60, ... For example 8
 * has divisors 1, 2, 4, 8, so the count is 4, and 4 divides 8. The name comes
 * from the fact that n is a multiple of the number of ways it can be factored
 * into a product of two positive integers.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n sqrt n) – each number is factored by trial division
 *   Space: O(n) for the result list and the display grid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The number being tested is YELLOW (comparing).
 *   - The divisibility check is PINK (highlight).
 *   - Confirmed numbers are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every odd refactorable number is a perfect square.
 *   - The sequence is infinite; it contains all numbers of the form
 *     2^(2^k - k) for large enough k.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Count the positive divisors of n by trial division up to its square root.
 *
 * @param n The number to factor.
 * @returns The divisor count.
 */
function divisorCount(n: number): number {
    let count = 0;
    for (let d = 1; d * d <= n; d += 1) {
        if (n % d === 0) {
            count += d * d === n ? 1 : 2;
        }
    }
    return count;
}

/**
 * Build the number grid.
 *
 * @param limit Largest number to display.
 * @param found Numbers already confirmed.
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
 * The refactorable number scanner.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    // Cap the scan: every value spawns several frames holding the whole grid.
    const limit =
        typeof task.n === "number" && task.n >= 1 ? Math.min(500, Math.floor(task.n)) : 60;

    const found = new Set<number>();
    const checked = new Set<number>();
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(limit, found, checked),
        edges: [],
        description: `Scanning 1..${limit} for refactorable numbers.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { count: 0, limit },
    };
    step += 1;

    for (let value = 1; value <= limit; value += 1) {
        const divisors = divisorCount(value);

        yield {
            stepNumber: step,
            entities: makeCells(limit, found, checked, new Map([[value, "comparing"]])),
            edges: [],
            description: `${value} has ${divisors} divisors.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { count: found.size, value, divisors },
        };
        step += 1;

        const divides = value % divisors === 0;

        yield {
            stepNumber: step,
            entities: makeCells(limit, found, checked, new Map([[value, "highlight"]])),
            edges: [],
            description: divides
                ? `${divisors} divides ${value}.`
                : `${divisors} does not divide ${value}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { count: found.size, value, divisors, divides },
        };
        step += 1;

        if (divides) {
            found.add(value);
            yield {
                stepNumber: step,
                entities: makeCells(limit, found, checked),
                edges: [],
                description: `${value} is refactorable.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { count: found.size, value, divisors },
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
        description: `Found ${numbers.length} refactorable numbers up to ${limit}: ${numbers.join(", ")}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { count: numbers.length, limit, numbers },
    };
}

/** The refactorable number module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Count how many divisors a number has, then ask whether that count divides the number. Numbers that pass have a neat self-referential property: the number is a multiple of its own divisor count.",
        invariants: [
            "Every number before the current one has been classified.",
            "The divisor count is exact because trial division visits every factor pair once.",
        ],
        correctness:
            "For each d up to sqrt(n), the loop finds the pair (d, n/d) exactly when d divides n, adding one for a square root and two otherwise. That enumerates every positive divisor once, so the count is tau(n). The test n % tau(n) === 0 is then literally the definition of refactorable.",
        complexityRationale:
            "Trial division to sqrt(n) costs O(sqrt n) per number, so the scan is O(n sqrt n). The grid and result list are O(n).",
        uses: [
            "Recreational number theory",
            "Teaching divisor counting and multiplicative functions",
            "Constructing integer sequences for OEIS-style catalogs",
        ],
        references: [
            "OEIS A033950: Refactorable numbers",
            "Sloane and Plouffe, The Encyclopedia of Integer Sequences, 1995",
        ],
        workedExample:
            "8 has divisors 1, 2, 4, 8, so tau(8) = 4. Since 8 = 2 * 4, 8 is refactorable. 10 also has four divisors, but 10 is not a multiple of 4, so 10 is not.",
    },
    id: "refactorable-numbers",
    name: "Refactorable Numbers",
    category: "math",
    complexity: { time: "O(n sqrt n)", space: "O(n)" },
    // Reaches 60, which is itself refactorable, after many rejections.
    defaultInput: { n: 60 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the limit and an empty list",
        "take the next number n and count its divisors",
        "check whether the divisor count divides n",
        "if it does, record n",
        "done: return the list",
    ],
};

export default module;
