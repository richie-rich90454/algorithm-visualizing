/**
 * giuga-numbers.ts – Giuga Numbers
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A composite n is a Giuga number when, for every prime p dividing n, the
 * number p divides n/p - 1, and the fractions 1/p over the prime factors add
 * up to 1 + 1/n. Equivalently, the sum of n/p over the prime factors equals
 * n + 1. The smallest Giuga number is 30; the next is 858.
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
 *   - Confirmed Giuga numbers are GREEN (sorted).
 *   - Numbers already rejected are GRAY (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every Giuga number is composite and squarefree.
 *   - 30 qualifies: 2, 3, and 5 divide 14, 9, and 5, and 15 + 10 + 6 = 31.
 *   - No odd Giuga number is known; finding one is an open problem.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Distinct prime factors of a positive integer. */
function distinctPrimes(value: number): number[] {
    const primes: number[] = [];
    let rest = value;
    for (let p = 2; p * p <= rest; p += 1) {
        if (rest % p === 0) {
            primes.push(p);
            while (rest % p === 0) {
                rest /= p;
            }
        }
    }
    if (rest > 1) {
        primes.push(rest);
    }
    return primes;
}

/**
 * Build the number grid.
 *
 * @param limit Largest number to display.
 * @param found Numbers already confirmed as Giuga numbers.
 * @param checked Numbers already rejected.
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
    for (let value = 2; value <= limit; value += 1) {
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
            metadata: { row: Math.floor((value - 2) / cols), col: (value - 2) % cols },
        });
    }
    return cells;
}

/**
 * The Giuga number scanner generator.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const limit =
        typeof task.n === "number" && task.n >= 2 ? Math.min(Math.floor(task.n), 200) : 100;

    const found = new Set<number>();
    const checked = new Set<number>();
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(limit, found, checked),
        edges: [],
        description: `Scanning 2..${limit} for Giuga numbers.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { count: 0, limit },
    };
    step += 1;

    for (let value = 2; value <= limit; value += 1) {
        const primes = distinctPrimes(value);
        const squarefree = primes.reduce((product, p) => product * p, 1) === value;

        yield {
            stepNumber: step,
            entities: makeCells(limit, found, checked, value),
            edges: [],
            description: `${value} has distinct prime factors ${primes.join(", ")}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { count: found.size, value, primes: primes.slice() },
        };
        step += 1;

        if (primes.length === 1 || !squarefree) {
            const reason = squarefree ? "prime" : "not squarefree";
            checked.add(value);
            yield {
                stepNumber: step,
                entities: makeCells(limit, found, checked, value),
                edges: [],
                description: `${value} is skipped: ${reason}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { count: found.size, value, primes: primes.slice(), reason },
            };
            step += 1;
            continue;
        }

        let allDivide = true;
        for (const p of primes) {
            const quotient = value / p;
            const remainder = (quotient - 1) % p;
            if (remainder !== 0) {
                allDivide = false;
            }
            yield {
                stepNumber: step,
                entities: makeCells(limit, found, checked, value),
                edges: [],
                description: `${quotient} - 1 = ${quotient - 1}; ${quotient - 1} mod ${p} = ${remainder}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { count: found.size, value, primes: primes.slice(), p, quotient, remainder },
            };
            step += 1;
        }

        const sum = primes.reduce((total, p) => total + value / p, 0);
        yield {
            stepNumber: step,
            entities: makeCells(limit, found, checked, value),
            edges: [],
            description: `Sum of ${value}/p is ${sum}; the target is ${value + 1}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { count: found.size, value, primes: primes.slice(), sum, target: value + 1 },
        };
        step += 1;

        if (allDivide && sum === value + 1) {
            found.add(value);
            yield {
                stepNumber: step,
                entities: makeCells(limit, found, checked, value),
                edges: [],
                description: `${value} is a Giuga number.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: { count: found.size, value, primes: primes.slice(), sum },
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
        description: `Found ${numbers.length} Giuga numbers up to ${limit}: ${numbers.length > 0 ? numbers.join(", ") : "none"}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { count: numbers.length, limit, numbers },
    };
}

/** The Giuga number module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Giuga numbers are composites that are simultaneously Carmichael-like and primary-pseudoperfect-like. The practical test used here factors n, checks each prime against n/p - 1, and checks that the reciprocals of the primes sum to 1 + 1/n, which is the same as n/p summing to n + 1.",
        invariants: [
            "Every number before the current one has been classified.",
            "A Giuga number must be composite and squarefree.",
            "For a recorded n, every prime factor p satisfies p | (n/p - 1) and the n/p sum is n + 1.",
        ],
        correctness:
            "Multiplying the reciprocal condition by n gives sum(n/p) = n + 1, and the divisibility condition is checked directly for each prime factor. The squarefree requirement follows because a repeated prime would break the reciprocal identity. Since the loop visits every value once, the recorded set is exactly the Giuga numbers in range.",
        complexityRationale:
            "Factoring n by trial division costs O(sqrt(n)), and doing it for every value up to n gives O(n sqrt(n)). The per-factor checks are constant-time. The grid and the result list hold O(n) entries.",
        uses: [
            "Recreational number theory",
            "Studying the intersection of Carmichael and primary pseudoperfect numbers",
            "Searching for odd examples, which remain unknown",
        ],
        references: [
            "OEIS A007850: Giuga numbers",
            "Borwein, Bailey, and Girgensohn, Experimentation in Mathematics, 2004",
        ],
        workedExample:
            "For 30 = 2 x 3 x 5: 15 - 1 is divisible by 2, 10 - 1 is divisible by 3, and 6 - 1 is divisible by 5, while 15 + 10 + 6 = 31 = 30 + 1. So 30 is a Giuga number. For 12 = 2 x 2 x 3 the repeated factor rules it out.",
    },
    id: "giuga-numbers",
    name: "Giuga Numbers",
    category: "math",
    complexity: { time: "O(n sqrt(n))", space: "O(n)" },
    // Includes 30, the smallest Giuga number.
    defaultInput: { n: 100 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the limit and an empty list",
        "take the next number n and factor it",
        "skip n if it is prime or has a repeated prime factor",
        "for each prime factor p, check that p divides n/p minus 1",
        "sum n/p over the prime factors",
        "if the checks pass and the sum equals n plus 1, record n as Giuga",
        "done: return the list",
    ],
};

export default module;
