/**
 * liouville-function.ts – Liouville's Arithmetic Function
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Liouville's function λ(n) is +1 when n has an even total number of prime
 * factors counted with multiplicity, and −1 when that count is odd. Because
 * Ω(mn) = Ω(m) + Ω(n), λ is completely multiplicative, which makes its values
 * a useful sign pattern for studying the distribution of prime factors. This
 * module computes λ(1..n) and their running sum.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log log n) to build smallest prime factors, then O(n log n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each integer is a cell labeled with its λ value.
 *   - The number being factored is YELLOW (comparing).
 *   - Completed values are GREEN (sorted); unprocessed cells are gray.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - λ(1) is defined as +1 because 1 has zero prime factors.
 *   - The running sum is the summatory Liouville function L(n).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** The default limit. */
const DEFAULT_N = 24;

/**
 * Build the smallest-prime-factor table with a sieve.
 *
 * @param limit The largest number to cover.
 * @returns spf[k] is the smallest prime factor of k, or 0 for 0 and 1.
 */
function smallestPrimeFactors(limit: number): number[] {
    const spf = new Array<number>(limit + 1).fill(0);
    for (let p = 2; p <= limit; p += 1) {
        if (spf[p] !== 0) continue;
        for (let multiple = p; multiple <= limit; multiple += p) {
            if (spf[multiple] === 0) spf[multiple] = p;
        }
    }
    return spf;
}

/**
 * Build the number cells.
 *
 * @param limit The largest number.
 * @param values The λ values, where 0 means not yet computed.
 * @param current The number under consideration.
 * @param states Optional number → state overrides.
 * @returns Cell entities in an eight-column grid.
 */
function makeCells(
    limit: number,
    values: number[],
    current: number,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const cols = 8;
    for (let n = 1; n <= limit; n += 1) {
        const lambda = values[n] ?? 0;
        cells.push({
            id: `num-${n}`,
            type: "cell" as const,
            label: lambda === 0 ? `${n}:?` : `${n}:${lambda > 0 ? "+1" : "-1"}`,
            value: lambda,
            state: states.get(n) ?? (n < current ? "sorted" : n === current ? "comparing" : "unvisited"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: n, row: Math.floor((n - 1) / cols), col: (n - 1) % cols },
        });
    }
    return cells;
}

/**
 * The Liouville generator.
 *
 * @param input `{ n }` – the upper limit.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const limit = typeof task.n === "number" && task.n >= 1 ? Math.floor(task.n) : DEFAULT_N;
    const spf = smallestPrimeFactors(limit);
    const values = new Array<number>(limit + 1).fill(0);

    let step = 0;
    let sum = 0;

    values[1] = 1;
    sum = 1;

    yield {
        stepNumber: step,
        entities: makeCells(limit, values, 1),
        edges: [],
        description: `Ω(1) = 0, so λ(1) = +1 and the running sum is 1.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n: 1, omega: 0, lambda: 1, sum },
    };
    step += 1;

    for (let n = 2; n <= limit; n += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(limit, values, n),
            edges: [],
            description: `Process n = ${n}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { n, sum },
        };
        step += 1;

        let remaining = n;
        let omega = 0;
        while (remaining > 1) {
            const prime = spf[remaining] ?? remaining;
            yield {
                stepNumber: step,
                entities: makeCells(limit, values, n, new Map<number, EntityState>([[n, "active"]])),
                edges: [],
                description: `${remaining} is divisible by ${prime}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { n, prime, remaining },
            };
            step += 1;

            remaining = Math.floor(remaining / prime);
            omega += 1;

            yield {
                stepNumber: step,
                entities: makeCells(limit, values, n, new Map<number, EntityState>([[n, "active"]])),
                edges: [],
                description: `Ω(${n}) is now ${omega}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { n, omega },
            };
            step += 1;
        }

        const lambda = omega % 2 === 0 ? 1 : -1;
        values[n] = lambda;

        yield {
            stepNumber: step,
            entities: makeCells(limit, values, n),
            edges: [],
            description: `Ω(${n}) = ${omega} is ${omega % 2 === 0 ? "even" : "odd"}, so λ(${n}) = ${lambda > 0 ? "+1" : "-1"}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { n, omega, lambda },
        };
        step += 1;

        sum += lambda;

        yield {
            stepNumber: step,
            entities: makeCells(limit, values, n),
            edges: [],
            description: `Running sum L(${n}) = ${sum}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { n, sum },
        };
        step += 1;
    }

    const finalStates = new Map<number, EntityState>();
    for (let n = 1; n <= limit; n += 1) finalStates.set(n, "sorted");

    yield {
        stepNumber: step,
        entities: makeCells(limit, values, limit, finalStates),
        edges: [],
        description: `Done: λ values up to ${limit} sum to ${sum}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { sum, lambdas: values.slice(1) },
    };
}

/** The Liouville module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Break a number into prime factors and count them with multiplicity. An even count gives +1, an odd count gives −1. Since multiplying numbers adds their factor counts, the signs multiply too, which is why λ is completely multiplicative.",
        invariants: [
            "For every processed n, λ(n) = (−1)^Ω(n).",
            "The running sum equals the sum of λ(k) for all k processed so far.",
        ],
        correctness:
            "The sieve supplies a genuine prime factor at each step, so repeatedly dividing by it enumerates every prime factor exactly once per occurrence. The final count is therefore Ω(n), and its parity fixes the sign. Because λ(1) = 1 by the empty product, the running sum is the summatory function L(n).",
        complexityRationale:
            "The smallest-prime-factor sieve performs the harmonic sum of n/p over primes, which is O(n log log n). Factoring every n by repeated division costs O(log n) each, so O(n log n) overall, and the tables use O(n) space.",
        uses: [
            "Studying the distribution of prime factors",
            "Testing multiplicativity identities",
            "Ingredient in proofs about the summatory function L(n)",
        ],
        references: [
            "Hardy and Wright, An Introduction to the Theory of Numbers, Chapter XVI",
            "OEIS A008836, Liouville's function",
            "Crandall and Pomerance, Prime Numbers: A Computational Perspective",
        ],
        workedExample:
            "For n = 12 = 2 × 2 × 3, Ω = 3 is odd, so λ(12) = −1. For n = 36 = 2 × 2 × 3 × 3, Ω = 4 is even, so λ(36) = +1.",
    },
    id: "liouville-function",
    name: "Liouville Function",
    category: "math",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { n: DEFAULT_N },
    visualType: "grid",
    run,
    pseudocode: [
        "set Ω(1) = 0 and λ(1) = +1",
        "for each n from 2 to the limit",
        "divide n by its smallest prime factor",
        "count each prime factor with multiplicity",
        "λ(n) = +1 when the count is even, else -1",
        "add λ(n) to the running summatory total",
        "done: report the λ values and their sum",
    ],
};

export default module;
