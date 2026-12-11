/**
 * k-best-assignments.ts – K Best Assignments (Lawler's Procedure)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The assignment problem asks for the cheapest perfect matching between n
 * rows and n columns of a cost matrix. Often one optimum is not enough: we
 * want the k cheapest distinct assignments. Lawler's procedure turns any
 * solver for the single-best problem into an enumerator:
 *
 *   1. Solve the current subproblem and report its optimum.
 *   2. Partition the remaining solutions into n disjoint children. Child i
 *      fixes the first i edges of the reported solution and forbids edge i.
 *   3. Keep the children in a min-heap and repeat.
 *
 * Because the children partition the remaining solution space, no assignment
 * is reported twice and the heap order yields them in increasing cost.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k·n³·log(k·n)) – each Hungarian solve is O(n³)
 *   Space: O(k·n + n²)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Matrix cells show the original costs.
 *   - The reported assignment is GREEN (sorted).
 *   - Forced prefix cells are PINK (highlight).
 *   - Forbidden cells are RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Exact: returns the k cheapest assignments, with duplicates removed by
 *     construction.
 *   - Works with any single-best solver; only the partitioning is specific to
 *     assignments.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEntity,
    VisualFrame,
} from "@/types";

/** A value large enough to act as a forbidden entry but still finite. */
const BIG = 1_000_000;

interface Assignment {
    /** rows[row] = column chosen for that row. */
    rows: number[];
    cost: number;
}

/** Build matrix cell entities with `row,col` state overrides. */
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
                label: value >= BIG ? "×" : String(value),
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

/**
 * Hungarian algorithm for the square assignment problem.
 *
 * @param cost Square cost matrix; entries at least BIG are treated as
 *        forbidden.
 * @returns The optimal assignment, or null when none is finite.
 */
function hungarian(cost: number[][]): Assignment | null {
    const n = cost.length;
    if (n === 0) {
        return { rows: [], cost: 0 };
    }
    const u = new Array<number>(n + 1).fill(0);
    const v = new Array<number>(n + 1).fill(0);
    const p = new Array<number>(n + 1).fill(0);
    const way = new Array<number>(n + 1).fill(0);

    for (let i = 1; i <= n; i += 1) {
        p[0] = i;
        let j0 = 0;
        const minv = new Array<number>(n + 1).fill(Infinity);
        const used = new Array<boolean>(n + 1).fill(false);
        do {
            used[j0] = true;
            const i0 = p[j0] as number;
            let delta = Infinity;
            let j1 = 0;
            for (let j = 1; j <= n; j += 1) {
                if (used[j]) {
                    continue;
                }
                const current =
                    (cost[i0 - 1]?.[j - 1] ?? BIG) - (u[i0] ?? 0) - (v[j] ?? 0);
                if (current < (minv[j] ?? Infinity)) {
                    minv[j] = current;
                    way[j] = j0;
                }
                if ((minv[j] ?? Infinity) < delta) {
                    delta = minv[j] as number;
                    j1 = j;
                }
            }
            for (let j = 0; j <= n; j += 1) {
                if (used[j]) {
                    u[p[j] as number] = (u[p[j] as number] ?? 0) + delta;
                    v[j] = (v[j] ?? 0) - delta;
                } else {
                    minv[j] = (minv[j] ?? 0) - delta;
                }
            }
            j0 = j1;
        } while (p[j0] !== 0);
        do {
            const j1 = way[j0] as number;
            p[j0] = p[j1] as number;
            j0 = j1;
        } while (j0 !== 0);
    }

    const rows = new Array<number>(n).fill(-1);
    for (let j = 1; j <= n; j += 1) {
        const row = p[j] as number;
        if (row > 0) {
            rows[row - 1] = j - 1;
        }
    }
    let total = 0;
    for (let row = 0; row < n; row += 1) {
        total += cost[row]?.[rows[row] as number] ?? BIG;
    }
    return total >= BIG ? null : { rows, cost: total };
}

interface SearchNode {
    forced: Array<[number, number]>;
    banned: Set<string>;
    solution: Assignment;
    tie: number;
}

/** Generator entry point. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { cost?: number[][]; k?: number } | null) ?? {};
    const base: number[][] = task.cost ?? [
        [9, 2, 7, 8],
        [6, 4, 3, 7],
        [5, 8, 1, 8],
        [7, 6, 9, 4],
    ];
    const k = Math.max(1, task.k ?? 5);
    const n = base.length;

    let step = 0;
    let tie = 0;
    const reported: Assignment[] = [];

    const snap = (
        description: string,
        line: number,
        display: {
            forced?: Array<[number, number]>;
            banned?: Set<string>;
            solution?: Assignment;
        } = {},
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const states = new Map<string, EntityState>();
        const forced = new Set((display.forced ?? []).map(([r, c]) => `${r},${c}`));
        for (const key of display.banned ?? []) {
            states.set(key, "error");
        }
        for (const key of forced) {
            states.set(key, "highlight");
        }
        (display.solution?.rows ?? []).forEach((col, row) => {
            states.set(`${row},${col}`, "sorted");
        });
        return {
            stepNumber: step,
            entities: makeCells(base, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "matrix",
            meta: {
                rows: n,
                cols: n,
                rank: reported.length,
                ...meta,
            },
        };
    };

    if (n === 0) {
        yield snap("Empty cost matrix – there are no assignments.", 0);
        return;
    }

    const solve = (
        forced: Array<[number, number]>,
        banned: Set<string>,
    ): Assignment | null => {
        const matrix = base.map((row) => [...row]);
        for (const key of banned) {
            const [row, col] = key.split(",").map(Number);
            if (matrix[row] && col !== undefined) {
                (matrix[row] as number[])[col] = BIG;
            }
        }
        for (const [row, col] of forced) {
            for (let c = 0; c < n; c += 1) {
                if (c !== col && matrix[row]) {
                    (matrix[row] as number[])[c] = BIG;
                }
            }
            for (let r = 0; r < n; r += 1) {
                if (r !== row && matrix[r]) {
                    (matrix[r] as number[])[col] = BIG;
                }
            }
        }
        return hungarian(matrix);
    };

    yield snap("Start with one search node: no assignment is fixed or forbidden.", 0);
    step += 1;

    const root = solve([], new Set());
    if (!root) {
        yield snap("No complete assignment is possible.", 6);
        return;
    }
    yield snap(
        `Hungarian solves the root: cost ${root.cost}, assignment ${root.rows.join(", ")}.`,
        1,
        { solution: root },
    );
    step += 1;

    const heap: SearchNode[] = [{ forced: [], banned: new Set(), solution: root, tie: tie++ }];
    yield snap("Push the root optimum into the min-heap.", 2, { solution: root }, {
        heapSize: heap.length,
    });
    step += 1;

    while (heap.length > 0 && reported.length < k) {
        heap.sort((a, b) => a.solution.cost - b.solution.cost || a.tie - b.tie);
        yield snap(
            `${heap.length} candidate(s) in the heap; the cheapest costs ${(heap[0] as SearchNode).solution.cost}.`,
            3,
            {},
            { heapSize: heap.length },
        );
        step += 1;

        const node = heap.shift() as SearchNode;
        reported.push(node.solution);
        yield snap(
            `Reported assignment ${reported.length} of ${k}: cost ${node.solution.cost} (${node.solution.rows.join(", ")}).`,
            4,
            {
                forced: node.forced,
                banned: node.banned,
                solution: node.solution,
            },
            { best: node.solution.cost },
        );
        step += 1;

        const children: SearchNode[] = [];
        for (let i = 0; i < n; i += 1) {
            const forced: Array<[number, number]> = [
                ...node.forced,
                ...node.solution.rows.slice(0, i).map((col, row) => [row, col] as [number, number]),
            ];
            const banned = new Set(node.banned);
            banned.add(`${i},${node.solution.rows[i]}`);
            const solution = solve(forced, banned);
            if (solution) {
                children.push({ forced, banned, solution, tie: tie++ });
            }
        }

        yield snap(
            `Partition the rest into ${n} children: child i fixes the first i edges and forbids edge i.`,
            5,
            { solution: node.solution },
            { children: children.length },
        );
        step += 1;

        for (let i = 0; i < children.length; i += 1) {
            const child = children[i] as SearchNode;
            heap.push(child);
            yield snap(
                `Child ${i} solved at cost ${child.solution.cost} and pushed.`,
                6,
                {
                    forced: child.forced,
                    banned: child.banned,
                    solution: child.solution,
                },
                { heapSize: heap.length },
            );
            step += 1;
        }
    }

    const costs = reported.map((assignment) => assignment.cost);
    yield snap(
        `${reported.length} assignment(s) reported in increasing cost: ${costs.join(", ")}.`,
        6,
        { solution: reported[reported.length - 1] },
        { costs, done: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Solve the assignment problem once to get the best answer. To get the next best, split all remaining assignments into groups that cannot overlap: in group i, keep the first i choices of the best answer and forbid its i-th choice. Each group has its own best answer, so a heap over group optima produces the global k-best list.",
        invariants: [
            "The heap holds one representative optimum per live subproblem.",
            "The children of a popped node partition its remaining solutions, so no assignment is duplicated.",
            "Every popped node is cheaper than or equal to every node still in the heap.",
        ],
        correctness:
            "Consider the set of all assignments other than the popped optimum X. For any such assignment Y, let i be the first row where Y differs from X. Then Y lies in child i, which fixes rows 0..i-1 to X and forbids row i from using X's column. The children are disjoint and cover everything but X. Solving each child exactly and taking the global minimum over the heap therefore yields the next cheapest assignment, and induction gives the k cheapest.",
        complexityRationale:
            "Each Hungarian solve is O(n³). Reporting one assignment creates n children, so up to k·n solves happen, each costing O(n³), and heap operations add a log factor: O(k·n³·log(k·n)). The matrix, constraints, and heap use O(n² + k·n) space.",
        uses: [
            "Generating alternative schedules or routes ranked by cost",
            "Robust planning when the single optimum is fragile",
            "Ranking candidate matchings in marketplaces",
        ],
        references: [
            "Lawler, A procedure for computing the k best solutions to discrete optimization problems (1972)",
            "Murty, An algorithm for ranking all the assignments in order of increasing cost (1968)",
            "Kuhn, The Hungarian method for the assignment problem (1955)",
        ],
        workedExample:
            "For the 2×2 matrix [[2, 9], [9, 2]], the best assignment pairs each row with its cheap column for cost 4. Its children forbid one of those two edges, so each child must take a cost-9 edge and costs 11. The k-best sequence is 4, 11.",
    },
    id: "k-best-assignments",
    name: "K Best Assignments",
    category: "flow",
    complexity: { time: "O(k·n³·log(k·n))", space: "O(n² + k·n)" },
    defaultInput: {
        cost: [
            [9, 2, 7, 8],
            [6, 4, 3, 7],
            [5, 8, 1, 8],
            [7, 6, 9, 4],
        ],
        k: 5,
    },
    visualType: "matrix",
    run,
    pseudocode: [
        "initialize the search node with no fixed and no forbidden assignments",
        "solve the node's assignment problem with the Hungarian algorithm",
        "push the node's optimum into a min-heap keyed by total cost",
        "while fewer than k solutions are reported and the heap is non-empty:",
        "pop the cheapest node; its assignment is the next best solution",
        "for i = 0 to n−1, create a child that fixes the first i edges and forbids edge i",
        "solve each child and push it, then return the k cheapest assignments",
    ],
};

export default module;
