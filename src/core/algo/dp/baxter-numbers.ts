/**
 * baxter-numbers.ts – Baxter Numbers
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Baxter numbers count Baxter permutations: permutations that avoid the two
 * vincular patterns 3-14-2 and 2-41-3. The same sequence counts plane bipolar
 * orientations, diagonal rectangulations, and pairs of twin binary trees.
 *
 * The sequence satisfies the two-term recurrence
 *
 *   B[0] = B[1] = 1
 *   B[n] = ((7n^2 + 7n - 2) B[n-1] + 8(n-1)(n-2) B[n-2]) / ((n+2)(n+3))
 *
 * which is a compact form of the hypergeometric sum
 *
 *   B[n] = sum over k of C(n+1,k-1) C(n+1,k) C(n+1,k+1) / (C(n+1,1) C(n+1,2)).
 *
 * Why DP works: each value depends only on the two previous values, so a
 * one-dimensional table filled left to right solves every subproblem once.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The value being computed is YELLOW (comparing).
 *   - The two values feeding the recurrence are PINK (highlight).
 *   - Finished values are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every entry is a positive integer even though the recurrence divides.
 *   - B[n] also counts the paths of three vicious walkers of length n-1.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build bar entities for the Baxter table.
 *
 * @param values The partial table.
 * @param computedUpTo Highest index that has a final value.
 * @param states Optional index to state overrides.
 * @returns Bar entities.
 */
function makeBars(
    values: number[],
    computedUpTo: number,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: index <= computedUpTo ? String(value) : "·",
        value,
        state: states.get(index) ?? (index <= computedUpTo ? "sorted" : "unvisited"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/**
 * The Baxter-number generator.
 *
 * @param input `{ count }` – the largest index to compute.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { count?: number } | null) ?? {};
    const requested = typeof task.count === "number" ? Math.floor(task.count) : 8;
    // Cap the index so every intermediate product stays an exact double.
    const nMax = Math.max(2, Math.min(18, requested));

    const values = new Array<number>(nMax + 1).fill(0);
    values[0] = 1;
    values[1] = 1;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(values, 1),
        edges: [],
        description: "Seed the table: B[0] = 1 and B[1] = 1.",
        codeLineNumber: 0,
        layout: "array",
        meta: { nMax, values: [...values] },
    };
    step += 1;

    for (let n = 2; n <= nMax; n += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(
                values,
                n - 1,
                new Map<number, EntityState>([
                    [n, "comparing"],
                    [n - 1, "highlight"],
                    [n - 2, "highlight"],
                ]),
            ),
            edges: [],
            description: `Compute B[${n}] from B[${n - 1}] and B[${n - 2}].`,
            codeLineNumber: 1,
            layout: "array",
            meta: { n, values: [...values] },
        };
        step += 1;

        const a = (7 * n * n + 7 * n - 2) * (values[n - 1] ?? 0);
        yield {
            stepNumber: step,
            entities: makeBars(
                values,
                n - 1,
                new Map<number, EntityState>([
                    [n - 1, "comparing"],
                    [n, "highlight"],
                ]),
            ),
            edges: [],
            description: `First term: (7·${n}² + 7·${n} − 2)·B[${n - 1}] = ${a}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { n, a, values: [...values] },
        };
        step += 1;

        const b = 8 * (n - 1) * (n - 2) * (values[n - 2] ?? 0);
        yield {
            stepNumber: step,
            entities: makeBars(
                values,
                n - 1,
                new Map<number, EntityState>([
                    [n - 2, "comparing"],
                    [n, "highlight"],
                ]),
            ),
            edges: [],
            description: `Second term: 8·(${n - 1})·(${n - 2})·B[${n - 2}] = ${b}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { n, a, b, values: [...values] },
        };
        step += 1;

        const denominator = (n + 2) * (n + 3);
        values[n] = (a + b) / denominator;
        yield {
            stepNumber: step,
            entities: makeBars(
                values,
                n,
                new Map<number, EntityState>([[n, "comparing"]]),
            ),
            edges: [],
            description: `B[${n}] = (${a} + ${b}) / ${denominator} = ${values[n]}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { n, a, b, denominator, values: [...values] },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(
            values,
            nMax,
            new Map<number, EntityState>([[nMax, "comparing"]]),
        ),
        edges: [],
        description: `Baxter number B[${nMax}] = ${values[nMax]}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { nMax, values: [...values] },
    };
}

/** The Baxter-number module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Baxter permutations are the orderings that avoid two vincular patterns, and they show up wherever planar structures have two natural tree decompositions. Their count grows like 8^n, and the entries obey a two-term polynomial recurrence that can be evaluated with a single left-to-right pass.",
        invariants: [
            "B[n] is the exact number of Baxter permutations of length n.",
            "After processing index n, every entry B[0..n] is final.",
            "The recurrence divides evenly, so each B[n] is an integer.",
        ],
        correctness:
            "The closed hypergeometric sum counts Baxter permutations through a bijection with triples of nonintersecting lattice paths. Zeilberger's creative telescoping shows that this sum satisfies the displayed two-term recurrence with the stated initial values. Induction on n therefore identifies the recurrence values with the permutation counts, and each entry depends only on already-final entries.",
        complexityRationale:
            "Each index performs a constant number of arithmetic operations, so n indices cost O(n) time. The table stores one value per index, for O(n) space.",
        uses: [
            "Counting rectangulations used in VLSI floorplanning",
            "Enumerating plane bipolar orientations of planar maps",
            "Analyzing pairs of twin binary search trees",
        ],
        references: [
            "OEIS A001181, Baxter numbers",
            "Chung, Graham, Hoggatt, and Kleiman, The number of Baxter permutations, J. Combin. Theory Ser. A 24 (1978)",
            "Stanley, Enumerative Combinatorics, Vol. 2, Problem 6.55",
        ],
        workedExample:
            "For n = 4 the recurrence gives ((7·16 + 28 − 2)·6 + 8·3·2·2) / (6·7) = (828 + 96) / 42 = 22. Indeed every length-4 permutation is Baxter except 2413 and 3142.",
    },
    id: "baxter-numbers",
    name: "Baxter Numbers",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { count: 8 },
    visualType: "array",
    run,
    pseudocode: [
        "set up B[0] <- 1 and B[1] <- 1",
        "for n from 2 to N",
        "a <- (7n^2 + 7n - 2) * B[n-1]",
        "b <- 8(n-1)(n-2) * B[n-2]",
        "B[n] <- (a + b) / ((n+2)(n+3))",
        "answer <- B[N]",
    ],
};

export default module;
