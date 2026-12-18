/**
 * sphenic-numbers.ts – Sphenic Numbers
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A sphenic number is the product of three distinct primes, p × q × r. The
 * name comes from the Greek word for wedge. The smallest example is
 * 30 = 2 × 3 × 5. This module factors every number up to a limit and marks
 * those with exactly three distinct prime factors, each appearing once.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – smallest-prime-factor sieve plus one pass
 *   Space: O(n) for the sieve and the marks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each number is a cell in a ten-column grid.
 *   - The number being factored is YELLOW (comparing).
 *   - Sphenic numbers found are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A repeated prime factor disqualifies a number, e.g. 12 = 2² × 3.
 *   - Every sphenic number has exactly eight divisors.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** The default limit. */
const DEFAULT_N = 120;

/**
 * Build the smallest-prime-factor table.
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
 * @param limit The upper bound.
 * @param sphenic The numbers marked so far.
 * @param current The number being factored.
 * @param states Optional number → state overrides.
 * @returns Cell entities in a ten-column grid.
 */
function makeCells(
    limit: number,
    sphenic: Set<number>,
    current: number,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const cols = 10;
    for (let n = 1; n <= limit; n += 1) {
        cells.push({
            id: `num-${n}`,
            type: "cell" as const,
            label: String(n),
            value: n,
            state:
                states.get(n) ??
                (sphenic.has(n) ? "sorted" : n === current ? "comparing" : "unvisited"),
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
 * The sphenic number generator.
 *
 * @param input `{ n }` – the inclusive limit.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const limit =
        typeof task.n === "number" && task.n >= 1 ? Math.min(300, Math.floor(task.n)) : DEFAULT_N;
    const spf = smallestPrimeFactors(limit);
    const sphenic = new Set<number>();

    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(limit, sphenic, 0),
        edges: [],
        description: `Sieve smallest prime factors up to ${limit}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { limit, count: 0 },
    };
    step += 1;

    for (let m = 2; m <= limit; m += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(limit, sphenic, m),
            edges: [],
            description: `Factor ${m} into prime factors.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { m, count: sphenic.size },
        };
        step += 1;

        let remaining = m;
        let distinct = 0;
        let repeated = false;

        while (remaining > 1) {
            const prime = spf[remaining] ?? remaining;
            let exponent = 0;
            while (remaining % prime === 0) {
                remaining = Math.floor(remaining / prime);
                exponent += 1;
            }
            distinct += 1;

            yield {
                stepNumber: step,
                entities: makeCells(
                    limit,
                    sphenic,
                    m,
                    new Map<number, EntityState>([[m, "active"]]),
                ),
                edges: [],
                description: `${m} is divisible by ${prime}${exponent > 1 ? ` (${exponent} times)` : ""}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { m, prime, exponent },
            };
            step += 1;

            yield {
                stepNumber: step,
                entities: makeCells(
                    limit,
                    sphenic,
                    m,
                    new Map<number, EntityState>([[m, "active"]]),
                ),
                edges: [],
                description: `${m} has ${distinct} distinct prime factor(s) so far.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { m, distinct },
            };
            step += 1;

            if (exponent > 1) {
                repeated = true;
                yield {
                    stepNumber: step,
                    entities: makeCells(
                        limit,
                        sphenic,
                        m,
                        new Map<number, EntityState>([[m, "error"]]),
                    ),
                    edges: [],
                    description: `${prime} repeats in ${m} – it cannot be sphenic.`,
                    codeLineNumber: 5,
                    layout: "grid",
                    meta: { m, prime, exponent },
                };
                step += 1;
            }
        }

        if (distinct === 3 && !repeated) {
            sphenic.add(m);
            yield {
                stepNumber: step,
                entities: makeCells(
                    limit,
                    sphenic,
                    m,
                    new Map<number, EntityState>([[m, "sorted"]]),
                ),
                edges: [],
                description: `${m} has exactly three distinct prime factors – mark it sphenic.`,
                codeLineNumber: 1,
                layout: "grid",
                meta: { m, count: sphenic.size },
            };
            step += 1;
        }
    }

    const finalStates = new Map<number, EntityState>();
    for (const n of sphenic) finalStates.set(n, "sorted");
    const list = [...sphenic];

    yield {
        stepNumber: step,
        entities: makeCells(limit, sphenic, 0, finalStates),
        edges: [],
        description: `Done: ${list.length} sphenic number(s) up to ${limit}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { sphenic: list, count: list.length },
    };
}

/** The sphenic numbers module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Factor each number and keep only those that use three different primes, each exactly once. A fourth factor or a repeated prime immediately rules a number out.",
        invariants: [
            "A marked number has exactly three distinct prime factors with exponent one.",
            "Every factor extracted comes from the smallest-prime-factor table and divides the remaining value.",
        ],
        correctness:
            "Repeated division by the smallest prime factor removes every occurrence of each prime, so the exponent is exact and the distinct count is the number of different primes. The mark is set exactly when the count is three and no exponent exceeded one, which is the definition of a sphenic number. Conversely every sphenic number reaches that condition, so the final set is complete.",
        complexityRationale:
            "The sieve is O(n log log n) and the factorization pass costs O(n log n) because each number is divided at most log2 n times. The table and the marked set use O(n) space.",
        uses: [
            "Number theory exercises on divisor counts",
            "Classifying integers by their prime signature",
            "Teaching sieve-based factorization",
        ],
        references: [
            "OEIS A007304, Sphenic numbers",
            "Hardy and Wright, An Introduction to the Theory of Numbers",
            "Weisstein, MathWorld, Sphenic Number",
        ],
        workedExample:
            "30 = 2 × 3 × 5 has three distinct primes, so it is sphenic. 12 = 2 × 2 × 3 has only two distinct primes and a repeated one, so it is not. 42 = 2 × 3 × 7 is the next sphenic number.",
    },
    id: "sphenic-numbers",
    name: "Sphenic Numbers",
    category: "math",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { n: DEFAULT_N },
    visualType: "grid",
    run,
    pseudocode: [
        "sieve smallest prime factors up to the limit",
        "mark m when exactly three distinct primes remain",
        "for each number m",
        "divide out its smallest prime factor",
        "count how many distinct primes were removed",
        "reject m when any prime repeats",
        "done: report all sphenic numbers",
    ],
};

export default module;
