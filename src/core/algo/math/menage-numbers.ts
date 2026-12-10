/**
 * menage-numbers.ts - Count spouse-free circular seatings by inclusion-exclusion.
 *
 * Seat n couples around a circular table with men and women alternating and no
 * spouses adjacent. Fix the husbands in place, which removes the rotational
 * symmetry, leaving n gaps for the wives. For a set of k couples forced to sit
 * together there are (2n/(2n-k)) * C(2n-k, k) * (n-k)! arrangements, and
 * inclusion-exclusion over k gives the number with no forced couple at all.
 * The result is the menage number U_n: 1, 2, 13, 80, 579, ...
 *
 *   Time:  O(n^2) with exact big-integer arithmetic
 *   Space: O(n) for the factorials
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * One row of labeled cells.
 *
 * @param items Labels and values.
 * @returns Cell entities.
 */
function makeCells(items: Array<{ label: string; value: string; state?: EntityState }>): VisualEntity[] {
    return items.map((item, col) => ({
        id: `cell-0-${col}`,
        type: "cell" as const,
        label: item.label,
        value: item.value,
        state: item.state ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col },
    }));
}

/**
 * The menage number generator.
 *
 * @param input `{ n }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const n = Math.max(3, Math.min(10, typeof task.n === "number" ? Math.trunc(task.n) : 5));

    const facts: bigint[] = [1n];
    for (let i = 1; i <= 2 * n; i += 1) facts.push((facts[i - 1] as bigint) * BigInt(i));
    const binomial = (top: number, choose: number): bigint => {
        if (choose < 0 || choose > top) return 0n;
        return (facts[top] as bigint) / ((facts[choose] as bigint) * (facts[top - choose] as bigint));
    };

    let total = 0n;
    let step = 0;
    const frame = (
        codeLineNumber: number,
        description: string,
        cells: Array<{ label: string; value: string; state?: EntityState }>,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(cells),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { n, total: Number(total), ...meta },
    });

    yield frame(0, `Fix ${n} husbands around the circle, leaving ${n} gaps for the wives.`, [
        { label: "n", value: String(n), state: "active" },
        { label: "gaps", value: String(n), state: "highlight" },
    ]);

    const allSeatings = facts[n] as bigint;
    yield frame(1, `Without restrictions there are ${allSeatings} ways to seat the wives.`, [
        { label: "n!", value: String(allSeatings), state: "comparing" },
    ], { factorial: Number(allSeatings) });

    for (let k = 0; k <= n; k += 1) {
        yield frame(2, `Force ${k} couple(s) to sit together and count those seatings.`, [
            { label: "k", value: String(k), state: "comparing" },
            { label: "2n-k", value: String(2 * n - k), state: "idle" },
        ], { k });

        const choose = binomial(2 * n - k, k);
        const rest = facts[n - k] as bigint;
        const ways = (BigInt(2 * n) * choose * rest) / BigInt(2 * n - k);
        yield frame(3, `C(${2 * n - k}, ${k}) = ${choose} and (n-k)! = ${rest}, so the block count is ${ways}.`, [
            { label: "k", value: String(k), state: "sorted" },
            { label: "C", value: String(choose), state: "comparing" },
            { label: "(n-k)!", value: String(rest), state: "highlight" },
            { label: "ways", value: String(ways), state: "active" },
        ], { k, choose: Number(choose), factorial: Number(rest), ways: Number(ways) });

        const signed = k % 2 === 0 ? ways : -ways;
        total += signed;
        yield frame(4, `Add the term ${signed}; the running total is ${total}.`, [
            { label: "k", value: String(k), state: "sorted" },
            { label: "term", value: String(signed), state: signed < 0n ? "error" : "sorted" },
            { label: "total", value: String(total), state: "active" },
        ], { k, term: Number(signed), total: Number(total) });
    }

    yield frame(5, `Done: ${total} valid seating(s) with no spouses adjacent for n = ${n}.`, [
        { label: "menage", value: String(total), state: "sorted" },
    ], { count: Number(total) });
}

/** The menage numbers module. */
const module: AlgorithmModule = {
    id: "menage-numbers",
    name: "Menage Numbers",
    category: "math",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { n: 5 },
    visualType: "grid",
    run,
    pseudocode: [
        "fix the n husbands around the circle, leaving n gaps",
        "start with all n factorial ways to seat the wives",
        "for each k from 0 to n, force k couples to be adjacent",
        "count these with (2n/(2n-k)) * C(2n-k, k) * (n-k)!",
        "add the term with sign (-1)^k to the running total",
        "done: the total counts seatings with no spouses adjacent",
    ],
    education: {
        intuition:
            "Fix the husbands so rotations no longer matter and the wives drop into n gaps. Some wives end up next to their own husband, which is what we want to forbid. Inclusion-exclusion handles that: count seatings where a chosen set of couples is adjacent, alternate the signs over the size of that set, and the couples that are adjacent cancel out exactly.",
        invariants: [
            "The husbands are fixed, so every seating counted corresponds to one permutation of wives into gaps.",
            "A term of size k counts seatings where a particular set of k couples is forced adjacent.",
            "After processing k, the running total equals the alternating sum of the terms seen so far.",
        ],
        correctness:
            "For any seating let A be the set of adjacent couples. It is counted once for every forced subset of A, with sign (-1)^|subset|. The binomial identity says the sum over subsets of A is zero unless A is empty, in which case it is one. Therefore the final alternating sum counts exactly the seatings with no adjacent couple. The block count is correct because forcing k couples merges them into k blocks, which are then arranged with the remaining wives in the stated number of ways.",
        complexityRationale:
            "There are n + 1 terms, and each needs binomial coefficients read from a factorial table built once, so the work is O(n^2) with exact big-integer arithmetic. The table holds 2n + 1 factorials, so space is O(n).",
        uses: [
            "Combinatorics exercises on inclusion-exclusion",
            "Counting constrained circular arrangements",
            "Deriving the OEIS menage sequence A000179",
        ],
        references: [
            "Tait, Note on the lady's menu problem, 1884",
            "Kaplansky, Solution of the menage problem, Bulletin of the AMS 49 (1943)",
            "OEIS A000179, Menage numbers",
        ],
        workedExample:
            "For n = 3 there is only one valid arrangement of the wives, so U_3 = 1. The terms are 6, -12, 9, -2, which sum to 1. For n = 4 the terms give 2, and for n = 5 they give 13.",
    },
};

export default module;
