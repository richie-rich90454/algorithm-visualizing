/**
 * count-ways-to-make-array-with-product.ts - Count Ways to Make Array With Product
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Count the ordered arrays of n positive integers whose product is k. Factor
 * k into prime powers, k = p1^e1 * p2^e2 * ... . Each prime is independent:
 * its ei copies of p must be spread over the n positions, and by stars and
 * bars there are C(ei + n - 1, n - 1) ways to do that. Multiplying the
 * independent counts gives the answer.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(sqrt(k) + n * log k)
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The table lists each prime found so far with its exponent and the
 *     number of distributions it contributes.
 *   - The factor being processed is YELLOW (comparing).
 *   - The running ways total is GREEN (sorted) after each update.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every array with product k corresponds to one distribution of each
 *     prime's exponent, and every such combination gives a valid array.
 *   - The running product never decreases.
 *   - A leftover prime larger than 1 has exponent 1 and contributes n ways.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/**
 * Build cell entities for a small matrix.
 *
 * @param matrix Row-major values.
 * @param states Optional "row,col" to state overrides.
 * @returns Cell entities.
 */
function makeCells(
    matrix: Array<Array<number | string>>,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const r = matrix[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/**
 * Stars-and-bars count of arrays with a fixed product.
 *
 * @param input `{ n, k }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; k?: number } | null) ?? {};
    const n = Math.max(1, Math.min(8, Math.floor(Number(task.n ?? 3)) || 3));
    const k = Math.max(1, Math.min(1_000_000, Math.floor(Number(task.k ?? 12)) || 12));
    const rows: Array<Array<number | string>> = [["prime", "exponent", "distributions"]];
    let ways = 1;
    let d = 2;
    let remaining = k;
    let step = 0;

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(rows, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { n, k, ways, ...meta },
    });

    yield frame(
        0,
        new Map([["0,0", "active"]]),
        `Count arrays of ${n} positive integers with product ${k}; start ways = 1 and d = 2.`,
    );

    while (d * d <= remaining) {
        if (remaining % d === 0) {
            let exponent = 0;
            while (remaining % d === 0) {
                remaining /= d;
                exponent += 1;
            }
            yield frame(
                1,
                new Map([[`${rows.length - 1},0`, "comparing"]]),
                `Prime ${d} divides the remaining product with exponent ${exponent}.`,
                { prime: d, exponent, remaining },
            );

            const a = exponent + n - 1;
            const b = n - 1;
            let choose = 1;
            for (let t = 0; t < b; t += 1) {
                choose = (choose * (a - t)) / (t + 1);
            }
            choose = Math.round(choose);
            yield frame(
                2,
                new Map([[`${rows.length - 1},1`, "active"]]),
                `Stars and bars: distribute ${exponent} copies of ${d} over ${n} slots, C(${a}, ${b}) = ${choose}.`,
                { prime: d, exponent, distributions: choose },
            );

            ways *= choose;
            rows.push([d, exponent, choose]);
            yield frame(
                3,
                new Map([[`${rows.length - 1},2`, "sorted"]]),
                `Multiply the independent counts: ways = ${ways}.`,
                { prime: d, distributions: choose },
            );
        }
        d += 1;
        yield frame(
            4,
            new Map([["0,0", "active"]]),
            `Advance the trial divisor to ${d}.`,
            { divisor: d, remaining },
        );
    }

    if (remaining > 1) {
        ways *= n;
        rows.push([remaining, 1, n]);
        yield frame(
            5,
            new Map([[`${rows.length - 1},2`, "sorted"]]),
            `The leftover prime ${remaining} has exponent 1 and can occupy any of ${n} slots: ways = ${ways}.`,
            { prime: remaining, exponent: 1, distributions: n },
        );
    }

    yield frame(
        6,
        new Map(rows.map((_, index) => [`${index},2`, "sorted"] as [string, EntityState])),
        `Done: there are ${ways} arrays of ${n} positive integers with product ${k}.`,
        { answer: ways },
    );
}

/** The array-product counting module, registered with the engine. */
const module: AlgorithmModule = {
    id: "count-ways-to-make-array-with-product",
    name: "Count Ways to Make Array With Product",
    category: "dynamic-programming",
    complexity: { time: "O(sqrt(k) + n * log k)", space: "O(1)" },
    defaultInput: { n: 3, k: 12 },
    visualType: "grid",
    run,
    pseudocode: [
        "ways <- 1; d <- 2; remaining <- k",
        "while d * d <= remaining: if d divides remaining, count its exponent e",
        "build binomial C(e + n - 1, n - 1) for distributing the exponent",
        "ways <- ways * C(e + n - 1, n - 1)",
        "d <- d + 1 and continue with the reduced remaining product",
        "if remaining > 1: ways <- ways * n for the leftover prime",
        "done: ways is the number of n-element arrays with product k",
    ],
    education: {
        intuition:
            "A product is governed independently by each prime. Once k is factored, deciding how many copies of a prime go into each array position is the only freedom left, and positions are distinguishable, so the count is a stars-and-bars distribution. Different primes never interact, which is why their counts multiply.",
        invariants: [
            "remaining times the primes already recorded equals the original k.",
            "ways equals the product of the distribution counts of every prime recorded so far.",
            "Each recorded exponent is distributed over exactly n array positions.",
        ],
        correctness:
            "Every array with product k has, for each prime p, exponent vector whose entries are nonnegative and sum to the exponent of p in k. Conversely any such family of vectors defines an array with product k, because multiplying the chosen prime powers in each position reconstructs k. The number of nonnegative integer vectors of length n summing to e is the stars-and-bars count C(e + n - 1, n - 1). The choices for distinct primes are independent, so the product of these counts is exact.",
        complexityRationale:
            "Trial division runs to at most sqrt(k). Each prime found costs O(n) work to evaluate the binomial, and there are at most log2(k) distinct primes, giving O(sqrt(k) + n * log k) time. Only a handful of scalars are stored, so space is O(1) apart from the visualization table.",
        uses: [
            "Counting multiplicative partitions of an integer",
            "Analyzing divisor lattices in number theory",
            "Enumerating factorizations for probabilistic models over products",
        ],
        references: [
            "Stanley, Enumerative Combinatorics, Volume 1, Cambridge University Press, 2011",
            "Ross, A First Course in Probability, 10th edition, Pearson, 2018",
            "LeetCode problem 1735, Count Ways to Make Array With Product",
        ],
        workedExample:
            "For n = 3 and k = 12 = 2^2 * 3, distributing the two 2s over three slots gives C(4, 2) = 6 ways, and distributing the single 3 gives C(3, 2) = 3 ways. The total is 6 * 3 = 18 arrays, such as (2, 2, 3), (1, 4, 3), and (12, 1, 1).",
    },
};

export default module;
