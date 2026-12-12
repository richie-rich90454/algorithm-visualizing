/**
 * smith-numbers.ts – Smith Numbers
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Smith number is a composite number whose digit sum equals the sum of the
 * digit sums of its prime factors, counted with multiplicity. For example,
 * 22 = 2 x 11, the digit sum of 22 is 4, and the factors contribute 2 + 2 = 4.
 * The module factors every number up to a limit and compares the two sums.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n sqrt(n)) – trial division for each number up to n
 *   Space: O(n) for the grid and the result list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The number being tested is YELLOW (comparing).
 *   - Confirmed Smith numbers are GREEN (sorted).
 *   - Rejected composites are GRAY (visited); primes stay unvisited.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every prime is excluded by definition, even though it trivially matches.
 *   - The factor sum counts repeated primes once per occurrence.
 *   - All Smith numbers below 100 are 4, 22, 27, 58, 85, and 94.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Sum of the decimal digits of a non-negative integer. */
function digitSum(value: number): number {
    let total = 0;
    let rest = value;
    while (rest > 0) {
        total += rest % 10;
        rest = Math.floor(rest / 10);
    }
    return total;
}

/** Prime factors with multiplicity, in nondecreasing order. */
function factorize(value: number): number[] {
    const factors: number[] = [];
    let rest = value;
    for (let p = 2; p * p <= rest; p += 1) {
        while (rest % p === 0) {
            factors.push(p);
            rest /= p;
        }
    }
    if (rest > 1) {
        factors.push(rest);
    }
    return factors;
}

/**
 * Build the number grid.
 *
 * @param limit Largest number to display.
 * @param found Numbers already confirmed as Smith numbers.
 * @param checked Composite numbers already rejected.
 * @param current Number under test, or -1.
 * @returns Cell entities in a ten-column grid.
 */
function makeCells(
    limit: number,
    found: Set<number>,
    checked: Set<number>,
    current = -1,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const cols = 10;
    for (let value = 1; value <= limit; value += 1) {
        let state: EntityState = "unvisited";
        if (found.has(value)) {
            state = "sorted";
        } else if (value === current) {
            state = "comparing";
        } else if (checked.has(value)) {
            state = "visited";
        }
        cells.push({
            id: `cell-${value}`,
            type: "cell",
            label: String(value),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: Math.floor((value - 1) / cols), col: (value - 1) % cols },
        });
    }
    return cells;
}

/**
 * The Smith number scanner generator.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const limit =
        typeof task.n === "number" && task.n >= 2 ? Math.min(Math.floor(task.n), 500) : 100;

    const found = new Set<number>();
    const checked = new Set<number>();
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(limit, found, checked),
        edges: [],
        description: `Scanning 2..${limit} for Smith numbers.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { count: 0, limit },
    };
    step += 1;

    for (let value = 2; value <= limit; value += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(limit, found, checked, value),
            edges: [],
            description: `Testing ${value}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { count: found.size, value },
        };
        step += 1;

        const factors = factorize(value);
        if (factors.length === 1) {
            yield {
                stepNumber: step,
                entities: makeCells(limit, found, checked, value),
                edges: [],
                description: `${value} is prime, so it is skipped.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { count: found.size, value, factors: factors.slice() },
            };
            step += 1;
            continue;
        }

        yield {
            stepNumber: step,
            entities: makeCells(limit, found, checked, value),
            edges: [],
            description: `${value} = ${factors.join(" x ")}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { count: found.size, value, factors: factors.slice() },
        };
        step += 1;

        const valueSum = digitSum(value);
        yield {
            stepNumber: step,
            entities: makeCells(limit, found, checked, value),
            edges: [],
            description: `Digit sum of ${value} is ${valueSum}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { count: found.size, value, factors: factors.slice(), valueSum },
        };
        step += 1;

        const factorSum = factors.reduce((total, factor) => total + digitSum(factor), 0);
        yield {
            stepNumber: step,
            entities: makeCells(limit, found, checked, value),
            edges: [],
            description: `Factor digit sums add to ${factorSum}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { count: found.size, value, factors: factors.slice(), valueSum, factorSum },
        };
        step += 1;

        if (valueSum === factorSum) {
            found.add(value);
        } else {
            checked.add(value);
        }

        yield {
            stepNumber: step,
            entities: makeCells(limit, found, checked, value),
            edges: [],
            description:
                valueSum === factorSum
                    ? `${valueSum} equals ${factorSum}, so ${value} is a Smith number.`
                    : `${valueSum} differs from ${factorSum}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: { count: found.size, value, factors: factors.slice(), valueSum, factorSum },
        };
        step += 1;
    }

    const numbers = [...found].sort((a, b) => a - b);
    yield {
        stepNumber: step,
        entities: makeCells(limit, found, checked),
        edges: [],
        description: `Found ${numbers.length} Smith numbers up to ${limit}: ${numbers.join(", ")}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { count: numbers.length, limit, numbers },
    };
}

/** The Smith number module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Write a composite number as a product of primes, then add up the digits on both sides. If the digit sum of the number equals the total digit sum of its factors, the number is a Smith number. Primes are excluded because they would always match.",
        invariants: [
            "Every number before the current one has been classified.",
            "The factor list multiplies back to the number.",
            "A number is recorded only when it is composite and the two digit sums agree.",
        ],
        correctness:
            "Trial division removes every prime factor up to the square root of the remaining part, so the produced list is exactly the prime factorization with multiplicity. Digit sums are computed by repeated decimal division, which is exact. Comparing the two sums is precisely the defining test, and the composite check excludes the single-factor case, so the recorded set is exactly the Smith numbers in range.",
        complexityRationale:
            "Factoring one number by trial division costs O(sqrt(n)) in the worst case, and the scan does this for n numbers, giving O(n sqrt(n)). The grid holds n cells and the result list at most n entries, so the space is O(n).",
        uses: [
            "Recreational number theory",
            "Exercising factorization and digit manipulation together",
            "Generating sequences for OEIS-style catalogs",
        ],
        references: [
            "OEIS A006753: Smith numbers",
            "Wilansky, Smith numbers, Two-Year College Mathematics Journal, 1982",
        ],
        workedExample:
            "For 27 = 3 x 3 x 3, the digit sum is 2 + 7 = 9 and the factors contribute 3 + 3 + 3 = 9, so 27 is a Smith number. For 22 = 2 x 11, both sides are 4. For 12 = 2 x 2 x 3, the digit sum is 3 but the factors give 7, so 12 is rejected.",
    },
    id: "smith-numbers",
    name: "Smith Numbers",
    category: "math",
    complexity: { time: "O(n sqrt(n))", space: "O(n)" },
    // Includes all six Smith numbers below 100.
    defaultInput: { n: 100 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the limit and an empty list",
        "take the next number n",
        "if n is prime, skip it",
        "factor n into primes with multiplicity",
        "compute the digit sum of n",
        "compute the sum of the digit sums of the factors",
        "if the two sums are equal, record n as a Smith number",
        "done: return the list",
    ],
};

export default module;
