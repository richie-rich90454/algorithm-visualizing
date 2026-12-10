/**
 * assignment-bitmask-dp.ts - Assignment (Bitmask DP)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Textbook dynamic programming: dp[mask] <- min over j in mask of dp[mask ^ (1<<j)] + cost[k-1][j].
 *
 * Why DP works: optimal substructure lets larger answers build on smaller
 * ones, and overlapping subproblems mean each state is solved once and reused.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n\u00b2\u00b72^n)
 *   Space: O(2^n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
   - The cell being computed is YELLOW (comparing).
   - Source cells for the transition are BLUE (active).
   - The optimal value and path are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - States build in dependency order so every transition reads final values.
 *   - The recurrence above is the single idea to memorize.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeCells(
    matrix: number[][],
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { cost?: number[][] } | null) ?? {};
    const cost = task.cost ?? [
        [9, 2, 7],
        [6, 4, 3],
        [5, 8, 1],
    ];
    let step = 0;
    if (cost.length === 0) {
        yield {
            stepNumber: step,
            entities: makeCells([[0]]),
            edges: [],
            description: "Empty cost matrix \u2013 cost 0.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { step },
        };
        return;
    }
    const n = cost.length;
    const size = 1 << n;
    const INF = 1e9;
    const dp: number[] = new Array<number>(size).fill(INF);
    dp[0] = 0;
    const show = () => [dp.map((v) => (v >= INF ? -1 : v))];
    const popcount = (x: number): number => {
        let c = 0;
        while (x > 0) {
            c += x & 1;
            x >>= 1;
        }
        return c;
    };
    yield {
        stepNumber: step,
        entities: makeCells(show()),
        edges: [],
        description: `Assign ${n} workers to ${n} jobs. dp[0] = 0.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n },
    };
    step += 1;
    for (let k = 1; k <= n; k += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(show()),
            edges: [],
            description: `Worker ${k - 1}: process every mask with popcount ${k}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { n, k },
        };
        step += 1;
        for (let mask = 0; mask < size; mask += 1) {
            if (popcount(mask) !== k) continue;
            let best = INF;
            for (let j = 0; j < n; j += 1) {
                if ((mask & (1 << j)) !== 0) {
                    const cand = (dp[mask ^ (1 << j)] ?? INF) + (cost[k - 1]?.[j] ?? 0);
                    if (cand < best) best = cand;
                }
            }
            dp[mask] = best;
            yield {
                stepNumber: step,
                entities: makeCells(show(), new Map<string, EntityState>([[`0,${mask}`, "comparing"]])),
                edges: [],
                description: `dp[${mask}] = ${best >= INF ? "inf" : best}: best cost assigning ${k} workers to the jobs in this mask.`,
                codeLineNumber: 1,
                layout: "grid",
                meta: { n, mask, k },
            };
            step += 1;
        }
        const states = new Map<string, EntityState>([[`0,${size - 1}`, "comparing"]]);
        yield {
            stepNumber: step,
            entities: makeCells(show(), states),
            edges: [],
            description: `Worker ${k - 1} placed: dp[${size - 1}] = ${dp[size - 1] >= INF ? "inf" : dp[size - 1]}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { n },
        };
        step += 1;
    }
    const answer = dp[size - 1] ?? 0;
    yield {
        stepNumber: step,
        entities: makeCells(show(), new Map([[`0,${size - 1}`, "sorted"]])),
        edges: [],
        description: `Traceback: min assignment cost = ${answer}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { answer },
    };
}

const module: AlgorithmModule = {

    education: {
        "intuition": "The assignment problem pairs workers with jobs at minimum cost. Bitmask DP encodes which jobs are already assigned as a bit pattern, so dp[mask] is the cheapest way to fill those positions. Building masks by popcount lets each state be computed from states with one fewer assigned job.",
        "invariants": [
            "dp[mask] is the minimum cost of assigning jobs in mask to the first popcount(mask) workers.",
            "Every transition assigns exactly one new job.",
            "Masks with k bits are all finalized before any mask with k+1 bits is used."
        ],
        "correctness": "Any assignment of k workers corresponds to a mask and a last-assigned job, so considering every choice of that job enumerates all optimal substructures. The recurrence takes the minimum over those choices, and processing masks by popcount guarantees each source is final. Hence the full mask holds the true minimum cost.",
        "complexityRationale": "There are 2^n masks and each tries up to n jobs, costing O(n^2 * 2^n) time including indexing. The DP array over masks uses O(2^n) space.",
        "uses": [
            "Assigning tasks to agents with minimal cost",
            "Minimum weight perfect matching in small bipartite graphs",
            "Scheduling problems with a small number of jobs"
        ],
        "references": [
            "Cormen et al., Introduction to Algorithms, Chapter 24",
            "Kleinberg and Tardos, Algorithm Design, Chapter 6"
        ],
        "workedExample": "With cost matrix [[9,2,7],[6,4,3],[5,8,1]] the DP builds all eight masks. The full mask picks job 1 for worker 0, job 0 for worker 1, and job 2 for worker 2, for a total cost of 2+6+1 = 9."
    },
    id: "assignment-bitmask-dp",
    name: "Assignment (Bitmask DP)",
    category: "dynamic-programming",
    complexity: { time: "O(n\u00b2\u00b72^n)", space: "O(2^n)" },
    defaultInput: {
        cost: [
            [9, 2, 7],
            [6, 4, 3],
            [5, 8, 1],
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up n x n cost matrix, dp[mask] <- infinity, dp[0] <- 0",
        "mask over jobs holds which jobs are taken so far; dp[mask] <- min over j in mask of dp[mask ^ (1<<j)] + cost[k-1][j]",
        "iterate masks grouped by popcount k = worker index",
        "fill dp for all masks with k bits before moving to k+1",
        "track best cost per mask across worker assignments; answer <- dp[(1<<n)-1] with assignment reconstructed via parent",
    ],
};

export default module;
