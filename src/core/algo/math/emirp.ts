/**
 * emirp.ts – Emirps (Reversible Primes)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An emirp is a prime whose decimal digits, read backwards, form a different
 * prime. For example 13 and 31 are both prime, so both are emirps; 11 reverses
 * to itself and is excluded. This module sieves the primes up to a limit,
 * reverses each prime, and tests the reversal for primality.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log log n) for the sieve plus O(π(n) √n) for reversal tests
 *   Space: O(n) for the sieve
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each number is a cell in a ten-column grid.
 *   - The prime being examined is YELLOW (comparing).
 *   - Confirmed emirps are PINK (path); other primes are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Excluding palindromic primes is what makes the reversal "different".
 *   - A reversal can exceed the sieve limit, so it is tested independently.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** The default limit. */
const DEFAULT_N = 100;

/**
 * Sieve of Eratosthenes.
 *
 * @param limit The inclusive upper bound.
 * @returns isPrime[k] for 0 ≤ k ≤ limit.
 */
function sieve(limit: number): boolean[] {
    const isPrime = new Array<boolean>(limit + 1).fill(true);
    isPrime[0] = false;
    isPrime[1] = false;
    for (let p = 2; p * p <= limit; p += 1) {
        if (!isPrime[p]) continue;
        for (let multiple = p * p; multiple <= limit; multiple += p) isPrime[multiple] = false;
    }
    return isPrime;
}

/**
 * Reverse the decimal digits of a non-negative integer.
 *
 * @param n The number.
 * @returns The reversal, with leading zeros dropped.
 */
function reverseDigits(n: number): number {
    let x = n;
    let reversed = 0;
    while (x > 0) {
        reversed = reversed * 10 + (x % 10);
        x = Math.floor(x / 10);
    }
    return reversed;
}

/**
 * Trial-division primality test that does not depend on a sieve limit.
 *
 * @param n The candidate.
 * @returns True when n is prime.
 */
function isPrimeByTrial(n: number): boolean {
    if (n < 2) return false;
    if (n % 2 === 0) return n === 2;
    for (let d = 3; d * d <= n; d += 2) if (n % d === 0) return false;
    return true;
}

/**
 * Build the number cells.
 *
 * @param limit The upper bound.
 * @param isPrime The sieve result.
 * @param emirps The emirps found so far.
 * @param current The prime being examined.
 * @param states Optional number → state overrides.
 * @returns Cell entities in a ten-column grid.
 */
function makeCells(
    limit: number,
    isPrime: boolean[],
    emirps: number[],
    current: number,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const cols = 10;
    const emirpSet = new Set(emirps);
    for (let n = 2; n <= limit; n += 1) {
        const fallback: EntityState = emirpSet.has(n)
            ? "path"
            : n === current
              ? "comparing"
              : isPrime[n]
                ? "sorted"
                : "unvisited";
        cells.push({
            id: `num-${n}`,
            type: "cell" as const,
            label: String(n),
            value: n,
            state: states.get(n) ?? fallback,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: n, row: Math.floor((n - 2) / cols), col: (n - 2) % cols },
        });
    }
    return cells;
}

/**
 * The emirp generator.
 *
 * @param input `{ n }` – the inclusive limit.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const limit =
        typeof task.n === "number" && task.n >= 1
            ? Math.min(100000, Math.floor(task.n))
            : DEFAULT_N;
    const isPrime = sieve(limit);
    const emirps: number[] = [];

    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(limit, isPrime, emirps, 0),
        edges: [],
        description: `Sieve the primes up to ${limit}, then reverse each one.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { limit, count: 0 },
    };
    step += 1;

    for (let p = 2; p <= limit; p += 1) {
        if (!isPrime[p]) continue;

        yield {
            stepNumber: step,
            entities: makeCells(limit, isPrime, emirps, p),
            edges: [],
            description: `Examine the prime ${p}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { p, count: emirps.length },
        };
        step += 1;

        const reversed = reverseDigits(p);
        const reversalStates = new Map<number, EntityState>([[p, "comparing"]]);
        if (reversed >= 2 && reversed <= limit) reversalStates.set(reversed, "active");

        yield {
            stepNumber: step,
            entities: makeCells(limit, isPrime, emirps, p, reversalStates),
            edges: [],
            description: `Reverse the digits of ${p} to get ${reversed}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { p, reversed },
        };
        step += 1;

        if (reversed === p) {
            yield {
                stepNumber: step,
                entities: makeCells(limit, isPrime, emirps, p),
                edges: [],
                description: `${p} is a palindrome, so its reversal is itself – skip it.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { p, reversed },
            };
            step += 1;
            continue;
        }

        const prime = isPrimeByTrial(reversed);

        yield {
            stepNumber: step,
            entities: makeCells(
                limit,
                isPrime,
                emirps,
                p,
                new Map<number, EntityState>([[p, "comparing"]]),
            ),
            edges: [],
            description: `Test whether ${reversed} is prime: ${prime}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { p, reversed, prime },
        };
        step += 1;

        if (prime) {
            emirps.push(p);
            yield {
                stepNumber: step,
                entities: makeCells(limit, isPrime, emirps, p),
                edges: [],
                description: `${p} and ${reversed} are both prime – record ${p} as an emirp.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { p, reversed, count: emirps.length },
            };
            step += 1;
        }
    }

    const finalStates = new Map<number, EntityState>();
    for (const emirp of emirps) finalStates.set(emirp, "path");

    yield {
        stepNumber: step,
        entities: makeCells(limit, isPrime, emirps, 0, finalStates),
        edges: [],
        description: `Done: ${emirps.length} emirp(s) up to ${limit}: ${emirps.join(", ")}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { emirps, count: emirps.length },
    };
}

/** The emirp module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A number and its digit reversal are different numbers unless it is a palindrome. An emirp is a prime where both directions are prime. Sieve once, then check the reversal of each prime.",
        invariants: [
            "Every recorded emirp is prime and has a prime digit reversal different from itself.",
            "The sieve result is never modified during the scan.",
        ],
        correctness:
            "The sieve marks exactly the primes up to the limit. The reversal is computed by peeling decimal digits, which produces the same digits in the opposite order with leading zeros removed. Palindromes are skipped because their reversal is the same number. A prime whose reversal passes the independent trial-division test is therefore an emirp, and every emirp is found because every prime is examined.",
        complexityRationale:
            "The sieve costs O(n log log n). There are π(n) primes, and each reversal test costs O(√n) in the worst case, giving the stated total. The boolean sieve uses O(n) space.",
        uses: [
            "Recreational number theory and prime puzzles",
            "Teaching digit manipulation and primality testing",
            "Generating test cases for reversible arithmetic",
        ],
        references: [
            "OEIS A006567, Emirps (primes whose reversal is a different prime)",
            "Caldwell, Prime Curios! (reversible primes)",
            "Crandall and Pomerance, Prime Numbers: A Computational Perspective",
        ],
        workedExample:
            "For p = 13, the reversal is 31. Both 13 and 31 are prime and they differ, so 13 is an emirp. For p = 11 the reversal is 11, so it is skipped.",
    },
    id: "emirp",
    name: "Emirps",
    category: "math",
    complexity: { time: "O(n log log n + π(n)√n)", space: "O(n)" },
    defaultInput: { n: DEFAULT_N },
    visualType: "grid",
    run,
    pseudocode: [
        "sieve the primes up to the limit",
        "for each prime p",
        "reverse the digits of p",
        "skip when the reversal equals p",
        "test whether the reversal is also prime, and record p as an emirp",
        "done: report all emirps",
    ],
};

export default module;
