/**
 * linear-partition-dp.ts - Linear Partition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Split a sequence of nonnegative weights into k contiguous, nonempty blocks
 * while keeping the heaviest block as light as possible:
 *
 *   dp[p][i] = min over j < i of max(dp[p-1][j], prefix[i] - prefix[j])
 *
 * Why DP works: the last block is a suffix, so the best split of the first i
 * items into p parts builds directly on the best split of the first j items
 * into p-1 parts. Prefix sums make every suffix weight O(1).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k*n^2)
 *   Space: O(k*n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The cell being filled is YELLOW (comparing).
 *   - The split point under test is BLUE (active).
 *   - The final answer is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Rows are part counts, columns are prefix lengths.
 *   - Cells with fewer items than parts are unreachable and stay infinite.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const INF = Number.POSITIVE_INFINITY;

/**
 * Build a matrix of cell entities for a frame.
 *
 * @param matrix The DP table.
 * @param states Optional `row,col` to state overrides.
 * @returns Cell entities carrying row and column metadata.
 */
function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const matrixRow = matrix[row];
        if (!matrixRow) {
            continue;
        }
        for (let col = 0; col < matrixRow.length; col += 1) {
            const value = matrixRow[col];
            if (value === undefined) {
                continue;
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value === INF ? "inf" : String(value),
                value: value === INF ? "inf" : value,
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
 * The Linear Partition generator.
 *
 * @param input `{ nums, parts }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { nums?: number[]; parts?: number } | null) ?? {};
    const nums = (Array.isArray(task.nums) ? task.nums : [7, 2, 5, 10, 8])
        .slice(0, 30)
        .map((v) => Math.max(0, Number(v) || 0));
    const parts =
        typeof task.parts === "number" && Number.isFinite(task.parts) ? Math.floor(task.parts) : 2;
    const n = nums.length;
    let step = 0;

    if (n === 0 || parts <= 0) {
        yield {
            stepNumber: step,
            entities: makeCells([[0]]),
            edges: [],
            description: "Empty input: nothing to partition.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { parts, items: n },
        };
        return;
    }

    const k = Math.min(parts, n);
    const prefix: number[] = new Array<number>(n + 1).fill(0);
    for (let i = 1; i <= n; i += 1) {
        prefix[i] = (prefix[i - 1] ?? 0) + (nums[i - 1] ?? 0);
    }

    const dp: number[][] = Array.from({ length: k + 1 }, () => new Array<number>(n + 1).fill(INF));
    dp[0][0] = 0;

    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Partition [${nums.join(", ")}] into ${k} parts. dp[0][0] = 0, other cells start at infinity.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { parts: k, items: n },
    };
    step += 1;

    for (let p = 1; p <= k; p += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(dp),
            edges: [],
            description: `Row ${p}: dp[${p}][i] is the lightest possible heaviest part for i items in ${p} parts.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { parts: k, items: n, p },
        };
        step += 1;

        for (let i = 1; i <= n; i += 1) {
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map<string, EntityState>([[`${p},${i}`, "comparing"]])),
                edges: [],
                description: `Compute dp[${p}][${i}]: try every split of the first ${i} items.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { parts: k, items: n, p, i },
            };
            step += 1;

            let best = INF;
            let bestJ = -1;
            for (let j = 0; j < i; j += 1) {
                const earlier = dp[p - 1]?.[j] ?? INF;
                const suffix = (prefix[i] ?? 0) - (prefix[j] ?? 0);
                const candidate = Math.max(earlier, suffix);
                const states = new Map<string, EntityState>([
                    [`${p},${i}`, "comparing"],
                    [`${p - 1},${j}`, "active"],
                ]);
                yield {
                    stepNumber: step,
                    entities: makeCells(dp, states),
                    edges: [],
                    description: `Split after ${j}: max(earlier ${earlier === INF ? "inf" : earlier}, suffix ${suffix}) = ${candidate === INF ? "inf" : candidate}.`,
                    codeLineNumber: 3,
                    layout: "grid",
                    meta: {
                        parts: k,
                        items: n,
                        p,
                        i,
                        j,
                        candidate: candidate === INF ? "inf" : candidate,
                    },
                };
                step += 1;
                if (candidate < best) {
                    best = candidate;
                    bestJ = j;
                }
            }

            dp[p][i] = best;
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map<string, EntityState>([[`${p},${i}`, "sorted"]])),
                edges: [],
                description: `dp[${p}][${i}] = ${best === INF ? "inf" : best} using the split after ${bestJ}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { parts: k, items: n, p, i, bestJ },
            };
            step += 1;
        }
    }

    const answer = dp[k]?.[n] ?? INF;
    yield {
        stepNumber: step,
        entities: makeCells(dp, new Map<string, EntityState>([[`${k},${n}`, "sorted"]])),
        edges: [],
        description: `Answer: the smallest largest part is ${answer === INF ? "inf" : answer}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { parts: k, items: n, answer: answer === INF ? "inf" : answer },
    };
}

/** The Linear Partition module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Linear partition splits a sequence into a fixed number of contiguous blocks so that the heaviest block is as light as possible. dp[p][i] considers the first i items in p parts: the last part is some suffix j..i, so the candidate is the larger of the best earlier split and that suffix sum. Trying every j and keeping the smallest candidate yields the optimum.",
        invariants: [
            "dp[p][i] is the minimum possible largest part when the first i items are split into p nonempty parts.",
            "Prefix sums turn every suffix weight into a single subtraction.",
            "Cells with fewer items than parts are unreachable and stay at infinity.",
        ],
        correctness:
            "In any optimal p-part split of the first i items the last block starts after some j. The first j items are split optimally into p-1 parts and the last block weighs prefix[i] - prefix[j], so enumerating j considers every split. Taking the minimum over j is therefore optimal, and induction on p and i proves the whole table correct.",
        complexityRationale:
            "There are k rows and n columns, and each cell tries up to n split points, for O(k*n^2) time. The table stores O(k*n) values.",
        uses: [
            "Distributing contiguous work across a fixed number of machines",
            "Balancing memory or disk segments",
            "Splitting a sorted stream into k near-equal ranges",
        ],
        references: [
            "Skiena, The Algorithm Design Manual, linear partition",
            "LeetCode problem 410, Split Array Largest Sum",
        ],
        workedExample:
            "For [7,2,5,10,8] in 2 parts the best split is [7,2,5] and [10,8], whose heavier part is 18. Every other split has a part of at least 23.",
    },
    id: "linear-partition-dp",
    name: "Linear Partition",
    category: "dynamic-programming",
    complexity: { time: "O(k·n²)", space: "O(k·n)" },
    defaultInput: { nums: [7, 2, 5, 10, 8], parts: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up prefix sums and dp[0][0] <- 0, all other cells <- infinity",
        "dp[p][i] holds the smallest largest part for i items in p parts",
        "for p <- 1 to k, for i <- 1 to n, try every split j < i",
        "candidate <- max(dp[p-1][j], prefix[i] - prefix[j])",
        "dp[p][i] <- the smallest candidate over all j",
        "answer <- dp[k][n]",
    ],
};

export default module;
