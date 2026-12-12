/**
 * cullen-numbers.ts – Cullen Numbers and Cullen Primes
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The n-th Cullen number is C(n) = n * 2^n + 1. This module builds each one
 * with exact BigInt arithmetic and tests it for primality by trial division up
 * to the square root. Cullen primes are rare: C(1) = 3 is prime and the next
 * one is at n = 141, so a short run mostly demonstrates the composition of the
 * numbers and the cost of a naive primality check.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n sqrt(C(n))) – trial division for each number
 *   Space: O(n) for the grid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The index being processed is YELLOW (comparing).
 *   - Indices whose value is prime are GREEN (sorted).
 *   - Composite indices are GRAY (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - C(n) is odd for every n, so 2 is never a divisor.
 *   - Every odd prime dividing C(n) has the form 2n k + 1 (a known result).
 *   - C(1) = 3, C(2) = 9, C(3) = 25, C(4) = 65.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Smallest divisor of a BigInt, or 0 when it is prime.
 *
 * @param value The number to test, at least 2.
 * @returns The smallest prime divisor, or 0.
 */
function smallestDivisor(value: bigint): bigint {
    if (value % 2n === 0n) {
        return 2n;
    }
    for (let d = 3n; d * d <= value; d += 2n) {
        if (value % d === 0n) {
            return d;
        }
    }
    return 0n;
}

/**
 * Build the index grid.
 *
 * @param limit Largest index to display.
 * @param prime Indices whose Cullen number is prime.
 * @param composite Indices already tested and found composite.
 * @param current Index under test, or -1.
 * @returns Cell entities in a ten-column grid.
 */
function makeCells(
    limit: number,
    prime: Set<number>,
    composite: Set<number>,
    current = -1,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const cols = 10;
    for (let n = 1; n <= limit; n += 1) {
        let state: EntityState = "unvisited";
        if (prime.has(n)) {
            state = "sorted";
        } else if (n === current) {
            state = "comparing";
        } else if (composite.has(n)) {
            state = "visited";
        }
        cells.push({
            id: `cell-${n}`,
            type: "cell",
            label: String(n),
            value: n,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: Math.floor((n - 1) / cols), col: (n - 1) % cols },
        });
    }
    return cells;
}

/**
 * The Cullen number generator.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const limit = typeof task.n === "number" && task.n >= 1 ? Math.min(Math.floor(task.n), 30) : 20;

    const prime = new Set<number>();
    const composite = new Set<number>();
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(limit, prime, composite),
        edges: [],
        description: `Testing Cullen numbers C(n) = n * 2^n + 1 for n = 1..${limit}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { limit, primes: [] },
    };
    step += 1;

    for (let n = 1; n <= limit; n += 1) {
        const power = 2n ** BigInt(n);

        yield {
            stepNumber: step,
            entities: makeCells(limit, prime, composite, n),
            edges: [],
            description: `2^${n} = ${power.toString()}, then C(${n}) = ${n} * 2^${n} + 1.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { n, power: power.toString(), primes: [...prime] },
        };
        step += 1;

        const value = BigInt(n) * power + 1n;

        yield {
            stepNumber: step,
            entities: makeCells(limit, prime, composite, n),
            edges: [],
            description: `C(${n}) = ${n} * ${power.toString()} + 1 = ${value.toString()}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { n, value: value.toString(), primes: [...prime] },
        };
        step += 1;

        const divisor = smallestDivisor(value);

        yield {
            stepNumber: step,
            entities: makeCells(limit, prime, composite, n),
            edges: [],
            description:
                divisor === 0n
                    ? `No divisor up to ${Math.floor(Math.sqrt(Number(value)))} was found.`
                    : `${value.toString()} is divisible by ${divisor.toString()}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: {
                n,
                value: value.toString(),
                divisor: divisor.toString(),
                primes: [...prime],
            },
        };
        step += 1;

        if (divisor === 0n) {
            prime.add(n);
        } else {
            composite.add(n);
        }

        yield {
            stepNumber: step,
            entities: makeCells(limit, prime, composite, n),
            edges: [],
            description:
                divisor === 0n
                    ? `C(${n}) is prime; recorded.`
                    : `C(${n}) is composite with smallest divisor ${divisor.toString()}.`,
            codeLineNumber: divisor === 0n ? 4 : 5,
            layout: "grid",
            meta: { n, value: value.toString(), divisor: divisor.toString(), primes: [...prime] },
        };
        step += 1;
    }

    const primes = [...prime].sort((a, b) => a - b);
    yield {
        stepNumber: step,
        entities: makeCells(limit, prime, composite),
        edges: [],
        description: `Done: Cullen primes with n <= ${limit}: ${primes.length > 0 ? primes.join(", ") : "none"}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { limit, primes, composite: [...composite] },
    };
}

/** The Cullen number module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Cullen numbers multiply an index by a power of two and add one. The value grows quickly, so the interesting question is which of them are prime. Trial division answers that for small indices, and the answer is almost always no.",
        invariants: [
            "C(n) is odd for every n, so the trial division starts at 3.",
            "The recorded divisor, when present, divides C(n) exactly.",
            "An index is marked prime only when no odd divisor up to the square root exists.",
        ],
        correctness:
            "Every composite number has a prime factor at most its square root, so testing all odd divisors up to that bound either finds a factor or proves primality. BigInt arithmetic is exact, so the tested value is the true Cullen number. The sets therefore record exactly the prime and composite indices.",
        complexityRationale:
            "Trial division for C(n) performs about sqrt(C(n)) / 2 BigInt remainders. Because C(n) grows like n * 2^n, the square root grows like 2^(n/2) * sqrt(n), which dominates the linear scan over indices. The grid stores one cell per index.",
        uses: [
            "Recreational number theory and prime searches",
            "Benchmarking naive primality testing",
            "Illustrating fast-growing integer sequences",
        ],
        references: [
            "OEIS A002064: Cullen numbers",
            "OEIS A005849: Cullen primes",
            "Cullen, Question 15897, The Educational Times, 1905",
        ],
        workedExample:
            "For n = 4, 2^4 = 16, so C(4) = 4 * 16 + 1 = 65 = 5 * 13, which is composite. For n = 1, C(1) = 3, which is prime. The next Cullen prime is C(141), far outside a short run.",
    },
    id: "cullen-numbers",
    name: "Cullen Numbers",
    category: "math",
    complexity: { time: "O(n sqrt(C(n)))", space: "O(n)" },
    // Small indices; only n = 1 is prime here.
    defaultInput: { n: 20 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the limit and an empty list of primes",
        "compute 2 to the power n",
        "form the Cullen number n times 2^n plus 1",
        "try divisors up to the square root",
        "if no divisor is found, record n as a Cullen prime",
        "otherwise keep the smallest divisor",
        "done: return the primes and the factorizations",
    ],
};

export default module;
