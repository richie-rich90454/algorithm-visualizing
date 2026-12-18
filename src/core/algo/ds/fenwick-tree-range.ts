/**
 * fenwick-tree-range.ts – Fenwick Tree (range update, range query)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The basic Fenwick tree supports point updates and prefix sums. Using TWO
 * Fenwick trees, it can also support range updates and range queries: a range
 * add of x to [l, r] becomes two point updates in each tree, and a range sum
 * query [l, r] combines prefix sums from both trees.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Range update / range query: O(log n)
 *   Space:                      O(n) – two trees
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two Fenwick trees are shown as two rows.
 *   - The cells touched by an update/query are YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - "Two trees instead of one" is the trick.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a two-row grid for the two Fenwick trees.
 *
 * @param tree1 The first Fenwick tree.
 * @param tree2 The second Fenwick tree.
 * @param states Optional `row,index` → state overrides.
 * @returns Cell entities with row/col metadata.
 */
function makeGrid(
    tree1: number[],
    tree2: number[],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    tree1.forEach((value, index) => {
        cells.push({
            id: `t1-${index}`,
            type: "cell" as const,
            label: String(value),
            value,
            state: states.get(`1,${index}`) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index },
        });
    });
    tree2.forEach((value, index) => {
        cells.push({
            id: `t2-${index}`,
            type: "cell" as const,
            label: String(value),
            value,
            state: states.get(`2,${index}`) ?? "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: index },
        });
    });
    return cells;
}

/**
 * The Fenwick Tree (range) generator.
 *
 * @param input `{ n, update, query }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            n?: number;
            update?: [number, number, number];
            query?: [number, number];
        } | null) ?? {};
    const n =
        typeof task.n === "number" && Number.isFinite(task.n) ? Math.max(0, Math.floor(task.n)) : 6;
    const update: [number, number, number] =
        Array.isArray(task.update) &&
        task.update.length >= 3 &&
        task.update.slice(0, 3).every((value) => Number.isFinite(value))
            ? [task.update[0]!, task.update[1]!, task.update[2]!]
            : [2, 4, 3];
    const query: [number, number] =
        Array.isArray(task.query) &&
        task.query.length >= 2 &&
        task.query.slice(0, 2).every((value) => Number.isFinite(value))
            ? [task.query[0]!, task.query[1]!]
            : [1, 5];

    let step = 0;

    // Two Fenwick trees.
    const tree1 = new Array<number>(n + 1).fill(0);
    const tree2 = new Array<number>(n + 1).fill(0);

    const addTo = (tree: number[], idx: number, delta: number): void => {
        // Positions are 1-based; index 0 would never advance (0 & -0 === 0).
        while (idx >= 1 && idx <= n) {
            tree[idx] = (tree[idx] ?? 0) + delta;
            idx += idx & -idx;
        }
    };

    const rangeAdd = (l: number, r: number, x: number): void => {
        addTo(tree1, l, x);
        addTo(tree1, r + 1, -x);
        addTo(tree2, l, x * (l - 1));
        addTo(tree2, r + 1, -x * r);
    };

    const prefixSum = (idx: number): number => {
        let sum1 = 0;
        let sum2 = 0;
        let i = idx;
        while (i > 0) {
            sum1 += tree1[i] ?? 0;
            sum2 += tree2[i] ?? 0;
            i -= i & -i;
        }
        return sum1 * idx - sum2;
    };

    // Frame 0: both trees empty.
    yield {
        stepNumber: step,
        entities: makeGrid(tree1.slice(1), tree2.slice(1)),
        edges: [],
        description: "Two Fenwick trees for range updates and range queries.",
        codeLineNumber: 0,
        layout: "grid",
        meta: { n },
    };
    step += 1;

    // Range update.
    const [l, r, x] = update;
    rangeAdd(l, r, x);
    yield {
        stepNumber: step,
        entities: makeGrid(tree1.slice(1), tree2.slice(1)),
        edges: [],
        description: `Range-updated: added ${x} to BIT1 and ${x} times index to BIT2 over [${l}, ${r}].`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { n },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeGrid(tree1.slice(1), tree2.slice(1)),
        edges: [],
        description: `Split [${l}, ${r}] into prefix queries at ${r} and ${l - 1}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { n },
    };
    step += 1;

    // Range query.
    const [ql, qr] = query;
    const rightPrefix = prefixSum(qr);
    yield {
        stepNumber: step,
        entities: makeGrid(tree1.slice(1), tree2.slice(1)),
        edges: [],
        description: `Prefix sum up to ${qr} combines both BIT results: ${rightPrefix}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { n, prefix: rightPrefix },
    };
    step += 1;
    const leftPrefix = prefixSum(ql - 1);
    yield {
        stepNumber: step,
        entities: makeGrid(tree1.slice(1), tree2.slice(1)),
        edges: [],
        description: `Prefix sum up to ${ql - 1} combines both BIT results: ${leftPrefix}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { n, prefix: leftPrefix },
    };
    step += 1;
    const sum = rightPrefix - leftPrefix;
    yield {
        stepNumber: step,
        entities: makeGrid(tree1.slice(1), tree2.slice(1)),
        edges: [],
        description: `Subtract prefixes to answer range sum [${ql}, ${qr}] = ${rightPrefix} - ${leftPrefix} = ${sum}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { n, sum },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeGrid(tree1.slice(1), tree2.slice(1)),
        edges: [],
        description: `Count BIT steps: each update and prefix query is O(log n).`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { n, sum },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeGrid(tree1.slice(1), tree2.slice(1)),
        edges: [],
        description: `Done: range [${ql}, ${qr}] sums to ${sum}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { n, sum },
    };
}

/** The Fenwick Tree (range) module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Two ordinary Fenwick trees can support both range updates and range queries. A range add of delta on [l, r] becomes a point add of delta at l and -delta at r+1 in the first tree, with a companion term in the second tree. Prefix sums from both trees then combine to give the value at any position.",
        invariants: [
            "BIT1 tracks the difference array of applied updates.",
            "BIT2 tracks delta times index to correct the linear term.",
            "Prefix sum at i equals i times sum(BIT1, i) minus sum(BIT2, i).",
        ],
        correctness:
            "Encoding a range add as two point adds makes the difference array represent exactly the added amounts. The prefix of the difference array gives the value at a point, and the second tree removes the extra accumulation that would otherwise grow with position. Combining the two reproduces the true array value.",
        complexityRationale:
            "A range update is two point updates per tree and a range query is two prefix queries, each O(log n), so operations are O(log n). Two trees of size n use O(n) space.",
        uses: [
            "Range-add and range-sum problems",
            "Batch increments in analytics counters",
            "Competitive programming range updates",
        ],
        references: [
            'Peter M. Fenwick, "A New Data Structure for Cumulative Frequency Tables", 1994',
            "Steven Halim, Competitive Programming 3, range-update Fenwick section",
        ],
        workedExample:
            "Add 3 to positions 2-4 of a length-6 array: BIT1 gets +3 at 2 and -3 at 5; BIT2 gets +6 at 2 and -15 at 5. Prefix sum at 3 is 3 * sum(BIT1,3) - sum(BIT2,3) = 3*3 - 6 = 3, the value at position 3.",
    },
    id: "fenwick-tree-range",
    name: "Fenwick Tree (Range)",
    category: "data-structures",
    complexity: { time: "O(log n) ops", space: "O(n)" },
    defaultInput: { n: 6, update: [2, 4, 3], query: [1, 5] },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize two BITs for range add and range sum",
        "add delta to BIT1 and delta times index to BIT2",
        "compare range bounds to split into prefix queries",
        "query prefix by combining both BIT results",
        "subtract prefixes to answer arbitrary range sum",
        "count BIT steps as O(log n) per operation",
        "done: structure holds array with range sum answer",
    ],
};

export default module;
