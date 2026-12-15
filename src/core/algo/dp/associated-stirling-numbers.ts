/**
 * associated-stirling-numbers.ts - Associated Stirling Numbers
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The r-associated Stirling numbers of the second kind, written S_r(i, k),
 * count the partitions of an i-element set into exactly k blocks, each of size
 * at least r. For r = 1 they reduce to the ordinary Stirling numbers of the
 * second kind. The DP recurrence is
 *
 *   S_r(i, k) = k * S_r(i-1, k) + C(i-1, r-1) * S_r(i-r, k-1)
 *
 * The first term puts element i into one of k existing blocks. The second
 * starts a new block by choosing r-1 partners and partitions the remaining
 * i-r elements into k-1 valid blocks.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2)
 *   Space: O(n^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being filled is YELLOW (comparing).
 *   - The source cells S[i-1][k] and S[i-r][k-1] are BLUE (active).
 *   - Finished entries are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - S_r(i, k) = 0 whenever i < k*r, since k blocks need at least k*r items.
 *   - The row sums count set partitions with every block of size at least r.
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

function binom(n: number, k: number): number {
    if (k < 0 || k > n) return 0;
    let result = 1;
    for (let i = 0; i < k; i += 1) {
        result = (result * (n - i)) / (i + 1);
    }
    return Math.round(result);
}

function makeCells(
    table: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < table.length; row += 1) {
        const tableRow = table[row];
        if (!tableRow) continue;
        for (let col = 0; col < tableRow.length; col += 1) {
            const value = tableRow[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "unvisited",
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; r?: number } | null) ?? {};
    const requestedN = typeof task.n === "number" ? Math.floor(task.n) : 6;
    const n = Math.max(0, Math.min(requestedN, 8));
    const requestedR = typeof task.r === "number" ? Math.floor(task.r) : 2;
    const r = Math.max(1, Math.min(requestedR, 4));

    const table: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(n + 1).fill(0));
    table[0]![0] = 1;
    let step = 0;

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(table, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(
        0,
        new Map([["0,0", "sorted"]]),
        `Set up S[0][0] = 1 for ${r}-associated Stirling numbers of the second kind.`,
        { n, r },
    );

    for (let i = 1; i <= n; i += 1) {
        for (let k = 1; k <= i; k += 1) {
            yield frame(
                1,
                new Map([[`${i},${k}`, "active"]]),
                `Compute S[${i}][${k}]: partitions of ${i} items into ${k} blocks.`,
                { i, k, r },
            );

            const join = k * (table[i - 1]?.[k] ?? 0);
            yield frame(
                2,
                new Map([
                    [`${i},${k}`, "comparing"],
                    [`${i - 1},${k}`, "active"],
                ]),
                `Join term: ${k} * S[${i - 1}][${k}] = ${k} * ${table[i - 1]?.[k] ?? 0} = ${join}.`,
                { i, k, join },
            );

            const choose = binom(i - 1, r - 1);
            const previous = i - r >= 0 ? (table[i - r]?.[k - 1] ?? 0) : 0;
            const fresh = choose * previous;
            yield frame(
                3,
                new Map([
                    [`${i},${k}`, "comparing"],
                    [`${Math.max(0, i - r)},${k - 1}`, "active"],
                ]),
                `Fresh block: C(${i - 1}, ${r - 1}) * S[${i - r}][${k - 1}] = ${choose} * ${previous} = ${fresh}.`,
                { i, k, choose, fresh },
            );

            table[i]![k] = join + fresh;
            yield frame(
                4,
                new Map([[`${i},${k}`, "sorted"]]),
                `S[${i}][${k}] = ${join} + ${fresh} = ${table[i]![k]}.`,
                { i, k, value: table[i]![k] ?? 0 },
            );

            if (i < k * r) {
                yield frame(
                    5,
                    new Map([[`${i},${k}`, "error"]]),
                    `Infeasible: ${k} block(s) of size at least ${r} need ${k * r} items but only ${i} exist.`,
                    { i, k, needed: k * r },
                );
            }
        }
    }

    const finalStates = new Map<string, EntityState>();
    for (let k = 0; k <= n; k += 1) {
        if ((table[n]?.[k] ?? 0) > 0) finalStates.set(`${n},${k}`, "sorted");
    }
    yield frame(
        6,
        finalStates,
        `Done: row ${n} counts partitions into k blocks of size at least ${r}.`,
        { answer: table[n] ?? [], table: table.map((row) => [...row]) },
    );
}

const module: AlgorithmModule = {
    id: "associated-stirling-numbers",
    name: "Associated Stirling Numbers",
    category: "dynamic-programming",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: { n: 6, r: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up S[0][0] <- 1 and leave every other entry 0",
        "for i <- 1 to n: for k <- 1 to i: compute S[i][k]",
        "join <- k * S[i-1][k], element i enters one of k blocks",
        "fresh <- C(i-1, r-1) * S[i-r][k-1], a new block of size r",
        "S[i][k] <- join + fresh",
        "only cells with i >= k*r can be nonzero",
        "done: S[n][k] counts partitions into k blocks of size at least r",
    ],
    education: {
        intuition:
            "Grow a partition one element at a time. Element i either joins a block that already exists, and there are k such blocks, or it founds a brand-new block together with r-1 chosen partners. In the second case the remaining i-r elements must still form k-1 valid blocks, which is exactly the subproblem S[i-r][k-1]. Adding the two disjoint cases gives the recurrence.",
        invariants: [
            "Every block counted in S[i][k] has size at least r.",
            "S[i][k] is zero when i < k*r.",
            "Each partition is counted exactly once by its treatment of element i.",
        ],
        correctness:
            "Take any valid partition of i elements into k blocks and look at the block containing element i. If that block existed before i was added, removing i leaves a valid partition of i-1 elements into k blocks, counted by the first term with k choices for the block. If the block has size exactly r at the moment i completes it, the other r-1 members are chosen in C(i-1, r-1) ways and the rest is a valid partition of i-r elements into k-1 blocks, counted by the second term. The two cases are disjoint and exhaustive, so the recurrence is exact.",
        complexityRationale:
            "There are about n^2/2 cells, and each one does constant work plus one binomial lookup, so the running time is O(n^2). The full table has (n+1)^2 entries, giving O(n^2) space; keeping only the rows that the recurrence references reduces this to O(n*r).",
        uses: [
            "Counting set partitions with a minimum block size",
            "Occupancy and birthday problems with bounded collisions",
            "Combinatorial identities for restricted structures",
        ],
        references: [
            "Comtet, Advanced Combinatorics, 1974",
            "Graham, Knuth and Patashnik, Concrete Mathematics, Chapter 6",
        ],
        workedExample:
            "With r = 2, S[3][1] = 1 * S[2][1] + C(2,1) * S[1][0] = 1 + 0 = 1, the single 3-element block. For S[4][2] the join term is 2 * S[3][2] = 0 and the fresh term is C(3,1) * S[2][1] = 3 * 1 = 3, so S[4][2] = 3, exactly the three ways to split four elements into two pairs. Cells such as (1,1) or (3,2) are flagged infeasible because i < k*r.",
    },
};

export default module;
