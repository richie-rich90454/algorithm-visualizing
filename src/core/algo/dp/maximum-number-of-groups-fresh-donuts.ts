/**
 * maximum-number-of-groups-fresh-donuts.ts - Maximum Number of Groups
 * Getting Fresh Donuts
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Donut batches are served in a fixed order, and a group is fresh when the
 * total size of its batches is divisible by batchSize. What matters about a
 * batch is only its size modulo batchSize, so the state is the multiset of
 * remainders seen so far together with the running prefix remainder. Batches
 * with remainder 0 close a group immediately.
 *
 *   best(counts, prefix) = max over r with counts[r] > 0 of
 *       [prefix + r = 0] + best(counts - e_r, (prefix + r) mod batchSize)
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(batchSize * S)
 *   Space: O(S)
 *   where S is the number of reachable remainder-count states.
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One row per remainder with its remaining count.
 *   - The chosen remainder is YELLOW (comparing).
 *   - The running prefix and best value are shown in the footer rows.
 *   - Memoized states are GREEN (sorted) once their optimum is known.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Remainder 0 batches each form a group on their own.
 *   - Adding a remainder r only changes the prefix to (prefix + r) mod b.
 *   - The answer never exceeds the total donut count divided by b.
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
 * Memoized remainder-multiset DP for fresh donut groups.
 *
 * @param input `{ batches, batchSize }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { batches?: number[]; batchSize?: number } | null) ?? {};
    const rawBatches = Array.isArray(task.batches) ? task.batches : [1, 2, 3, 4];
    const batches = rawBatches
        .slice(0, 9)
        .map((value) => Math.max(1, Math.min(30, Math.floor(Number(value)) || 1)));
    const batchSize = Math.max(1, Math.min(5, Math.floor(Number(task.batchSize ?? 3)) || 3));
    const counts: number[] = new Array<number>(batchSize).fill(0);
    for (const value of batches) counts[value % batchSize] = (counts[value % batchSize] ?? 0) + 1;
    const start = counts.slice(1);
    const memo = new Map<string, number>();
    let step = 0;

    const key = (c: number[], prefix: number): string => `${c.join(",")}|${prefix}`;

    const frame = (
        line: number,
        c: number[],
        prefix: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const matrix: Array<Array<number | string>> = [["remainder", "count"], [0, counts[0] ?? 0]];
        for (let index = 0; index < c.length; index += 1) matrix.push([index + 1, c[index] ?? 0]);
        matrix.push(["prefix", prefix]);
        return {
            stepNumber: step++,
            entities: makeCells(matrix, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { batchSize, prefix, ...meta },
        };
    };

    yield frame(
        0,
        start,
        0,
        new Map([["1,1", "active"]]),
        `Batches [${batches.join(", ")}] modulo ${batchSize}: ${counts.join(", ")}. Remainder-0 batches already close ${counts[0] ?? 0} group(s).`,
        { batches: batches.join(",") },
    );

    const solve = function* (c: number[], prefix: number): Generator<VisualFrame, number, unknown> {
        const stateKey = key(c, prefix);
        const cached = memo.get(stateKey);
        if (cached !== undefined) return cached;
        const total = c.reduce((sum, value) => sum + value, 0);
        if (total === 0) {
            memo.set(stateKey, 0);
            yield frame(1, c, prefix, new Map([["0,1", "sorted"]]), `Base case: no remainders left, so best = 0.`);
            return 0;
        }

        yield frame(
            2,
            c,
            prefix,
            new Map([["0,1", "comparing"]]),
            `State (${c.join(", ")}) with prefix ${prefix}: try every available remainder.`,
        );

        let best = 0;
        for (let index = 0; index < c.length; index += 1) {
            const r = index + 1;
            if ((c[index] ?? 0) === 0) continue;
            const nextPrefix = (prefix + r) % batchSize;
            yield frame(
                3,
                c,
                prefix,
                new Map([[`${r + 1},1`, "comparing"]]),
                `Take remainder ${r}: the prefix becomes (${prefix} + ${r}) mod ${batchSize} = ${nextPrefix}.`,
                { remainder: r, nextPrefix },
            );
            const next = c.slice();
            next[index] = (next[index] ?? 0) - 1;
            const sub = yield* solve(next, nextPrefix);
            const candidate = (nextPrefix === 0 ? 1 : 0) + sub;
            yield frame(
                4,
                c,
                prefix,
                new Map([[`${r + 1},1`, "active"]]),
                `Candidate through remainder ${r}: ${nextPrefix === 0 ? 1 : 0} closed group + ${sub} = ${candidate}.`,
                { remainder: r, candidate },
            );
            if (candidate > best) best = candidate;
        }

        memo.set(stateKey, best);
        yield frame(
            5,
            c,
            prefix,
            new Map([["0,1", "sorted"]]),
            `Best for (${c.join(", ")}) with prefix ${prefix} is ${best}; memoize it.`,
            { best },
        );
        return best;
    };

    const tail = yield* solve(start, 0);
    const answer = (counts[0] ?? 0) + tail;

    yield frame(
        6,
        start,
        0,
        new Map([["1,1", "sorted"]]),
        `Done: ${answer} fresh group(s) can be formed.`,
        { answer, closed: counts[0] ?? 0, tail },
    );
}

/** The fresh-donuts grouping module, registered with the engine. */
const module: AlgorithmModule = {
    id: "maximum-number-of-groups-fresh-donuts",
    name: "Maximum Number of Groups Getting Fresh Donuts",
    category: "dynamic-programming",
    complexity: { time: "O(batchSize * S)", space: "O(S)" },
    defaultInput: { batches: [1, 2, 3, 4], batchSize: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "bucket <- counts of batch sizes modulo batchSize; groups <- bucket[0]",
        "best(counts, prefix) <- 0 when every count is 0",
        "for each remainder r with count[r] > 0:",
        "newPrefix <- (prefix + r) mod batchSize",
        "candidate <- (1 if newPrefix = 0 else 0) + best(counts - r, newPrefix)",
        "best(state) <- max over r of candidate and memoize it",
        "done: groups + best(initial counts, 0) is the maximum",
    ],
    education: {
        intuition:
            "Only the running total modulo the batch size decides when a group closes, so individual batch sizes can be replaced by their remainders. The future depends on how many of each remainder are left and on the current prefix, which is exactly a small multiset state. Memoizing that state turns an exponential search over orderings into a table of subproblems.",
        invariants: [
            "The counts state plus the prefix summarizes everything the remaining choices can observe.",
            "Every closed group contributes exactly one when the prefix returns to zero.",
            "A remainder-0 batch closes a group without changing the prefix.",
        ],
        correctness:
            "Consider an optimal ordering of the remaining batches. Its first batch has some remainder r, after which the prefix is (prefix + r) mod b and the rest is an optimal ordering from the reduced state. Conversely, any choice r followed by an optimal solution of the reduced state is a valid ordering. Taking the maximum over r therefore equals the optimum by induction on the total remaining count, and the base case with nothing left is zero. Adding the remainder-0 groups, which are always fresh, gives the answer.",
        complexityRationale:
            "A state is a tuple of at most batchSize - 1 counts plus one prefix value, so there are S reachable states. Each state tries at most batchSize - 1 remainders and does constant work per trial, giving O(batchSize * S) time. The memo table stores one value per state, for O(S) space.",
        uses: [
            "Grouping deliveries into full-capacity batches",
            "Scheduling jobs so that each batch completes an integer number of cycles",
            "Teaching state compression over multisets",
        ],
        references: [
            "Bellman, Dynamic Programming, Princeton University Press, 1957",
            "LeetCode problem 1815, Maximum Number of Groups Getting Fresh Donuts",
        ],
        workedExample:
            "With batches 1, 2, 3, 4 and batch size 3, batch 3 closes a group on its own and 1 followed by 2 closes another, while the leftover 4 has remainder 1. The DP tries every remainder order and confirms that 2 is the maximum.",
    },
};

export default module;
