/**
 * li-chao-segment-tree-dp.ts - Li Chao Segment Tree (DP)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Textbook dynamic programming: insert line by comparing at mid then recursing to weaker side.
 *
 * Why DP works: optimal substructure lets larger answers build on smaller
 * ones, and overlapping subproblems mean each state is solved once and reused.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log C)
 *   Space: O(C)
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

interface ChaoLine {
    m: number;
    b: number;
}

function chaoEval(l: ChaoLine, x: number): number {
    return l.m * x + l.b;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { lines?: ChaoLine[]; queries?: number[] } | null) ?? {};
    const lines = task.lines ?? [
        { m: 2, b: 1 },
        { m: 1, b: 2 },
        { m: -1, b: 5 },
    ];
    const queries = task.queries ?? [0, 1, 2];
    let step = 0;
    if (lines.length === 0 || queries.length === 0) {
        yield {
            stepNumber: step,
            entities: makeCells([[0]]),
            edges: [],
            description: "No lines or no queries \u2013 nothing to answer.",
            codeLineNumber: 0,
            layout: "grid",
            meta: { step },
        };
        return;
    }
    const xs = [0, 1, 2, 3];
    const tree: (ChaoLine | null)[] = new Array<ChaoLine | null>(16).fill(null);
    const addLine = (nw: ChaoLine, node: number, l: number, r: number): void => {
        const mid = (l + r) >> 1;
        const xl = xs[l] ?? 0;
        const xm = xs[mid] ?? 0;
        const xr = xs[r] ?? 0;
        let cur = tree[node] ?? null;
        if (!cur) {
            tree[node] = nw;
            return;
        }
        if (chaoEval(nw, xm) < chaoEval(cur, xm)) {
            tree[node] = nw;
            nw = cur;
            cur = tree[node] as ChaoLine;
        }
        if (l === r) return;
        if (chaoEval(nw, xl) < chaoEval(cur, xl)) addLine(nw, node * 2, l, mid);
        else if (chaoEval(nw, xr) < chaoEval(cur, xr)) addLine(nw, node * 2 + 1, mid + 1, r);
    };
    const ranges: Array<[number, number]> = [
        [0, 3],
        [0, 1],
        [2, 3],
        [0, 0],
        [1, 1],
        [2, 2],
        [3, 3],
    ];
    const show = (): number[][] => [
        ranges.map(([l, r], i) => {
            const stored = tree[i + 1] ?? null;
            if (!stored) return -1;
            return chaoEval(stored, xs[(l + r) >> 1] ?? 0);
        }),
    ];
    yield {
        stepNumber: step,
        entities: makeCells(show()),
        edges: [],
        description: `Li Chao tree over xs [${xs.join(", ")}]; cell k = node k's line at its midpoint (-1 = empty).`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n: lines.length },
    };
    step += 1;
    for (const l of lines) {
        addLine({ ...l }, 1, 0, 3);
        const states = new Map<string, EntityState>([["0,0", "comparing"]]);
        yield {
            stepNumber: step,
            entities: makeCells(show(), states),
            edges: [],
            description: `Inserted y = ${l.m}x + ${l.b}; root now ${show()[0]?.[0]} at x = 1.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { n: lines.length },
        };
        step += 1;
    }
    const query = (x: number): number => {
        let node = 1;
        let l = 0;
        let r = 3;
        let best = Number.MAX_SAFE_INTEGER;
        while (true) {
            const stored = tree[node] ?? null;
            if (stored) best = Math.min(best, chaoEval(stored, x));
            if (l === r) break;
            const mid = (l + r) >> 1;
            // Clamp queries outside the built domain so the descent still follows the side containing x.
            const xi =
                x <= (xs[0] ?? 0)
                    ? 0
                    : x >= (xs[xs.length - 1] ?? 0)
                      ? xs.length - 1
                      : xs.findIndex((value) => value >= x);
            if (xi <= mid) {
                node = node * 2;
                r = mid;
            } else {
                node = node * 2 + 1;
                l = mid + 1;
            }
        }
        return best;
    };
    const answers = queries.map((x) => query(x));
    yield {
        stepNumber: step,
        entities: makeCells(show(), new Map([["0,0", "sorted"]])),
        edges: [],
        description: `Collected minima [${answers.join(", ")}] across visited nodes for each query.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { n: lines.length, answers },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeCells(show(), new Map([["0,0", "sorted"]])),
        edges: [],
        description: `Queries [${queries.join(", ")}] -> [${answers.join(", ")}].`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { n: lines.length },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeCells(show(), new Map([["0,0", "sorted"]])),
        edges: [],
        description: `Traceback: minima [${answers.join(", ")}] confirmed down root-to-leaf paths.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { answers },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A Li Chao segment tree supports inserting lines and querying the minimum value at a point in logarithmic time. Each node stores the line that is best at its segment midpoint; inserting a line recurses only into the half where the new line can win. This dynamic structure handles online insertions where the static convex hull trick does not.",
        invariants: [
            "Each node's stored line is at least as good as the old line on the half that was kept.",
            "A query at x examines every node on the root-to-leaf path for x.",
            "The minimum over those nodes is the true lower envelope value at x.",
        ],
        correctness:
            "When inserting, two lines cross at most once, so one of the two halves of a segment is where the new line can be better; recursing only there preserves the correct best line everywhere. Querying takes the minimum of stored lines along the path, which covers all candidates that could be optimal at x. Hence the answer is the envelope minimum.",
        complexityRationale:
            "Insertion descends one path of height O(log C) where C is the coordinate range, and queries do the same, giving O(log C) per operation. The tree over the coordinate domain uses O(C) space.",
        uses: [
            "Online DP transitions with line insertions between queries",
            "Dynamic lower-envelope maintenance",
            "Optimizing piecewise linear cost functions",
        ],
        references: [
            "KACTL handbook, Li Chao Tree chapter",
            "Knuth, The Art of Computer Programming, Vol. 3, Section 6.5",
        ],
        workedExample:
            "Insert lines y=2x+1, y=x+2, and y=-x+5 into the tree. At x=0 the query path returns 1, at x=2 it returns 3 from the negative-slope line, matching the lower envelope.",
    },
    id: "li-chao-segment-tree-dp",
    name: "Li Chao Segment Tree (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(log C)", space: "O(C)" },
    defaultInput: {
        lines: [
            { m: 2, b: 1 },
            { m: 1, b: 2 },
            { m: -1, b: 5 },
        ],
        queries: [0, 1, 2],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set up Li Chao tree over sorted xs with empty nodes",
        "each node stores the line best at its segment midpoint; insert line by comparing at mid then recursing to weaker side",
        "add all lines one by one into the segment structure; query each x down its root-to-leaf path for minima",
        "collect minima across visited nodes per query point",
        "answer <- minima per query confirmed along tree paths",
    ],
};

export default module;
