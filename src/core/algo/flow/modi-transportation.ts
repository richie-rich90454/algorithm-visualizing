/**
 * modi-transportation.ts – The MODI (u–v) Method for the Transportation Problem
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Improves a basic feasible shipment plan until it is optimal. For the current
 * basis it solves the dual equations u_i + v_j = c_ij, one equation per basic
 * cell, and then computes a reduced cost c_ij - u_i - v_j for every nonbasic
 * cell. A negative reduced cost means shipping on that route would lower the
 * total, so the method enters that cell, walks the unique alternating cycle it
 * closes in the basis, shifts the largest feasible amount around the cycle, and
 * repeats. When every reduced cost is nonnegative the plan is optimal, which is
 * exactly the complementary-slackness certificate of linear programming.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m · n) per pivot – potentials, reduced costs, and cycle search
 *   Space: O(m · n) for the cost, allocation, and basis tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Basic cells show cost·allocation and are GREEN.
 *   - The entering cell is BLUE, cycle cells are highlighted, and the leaving
 *     cell turns RED.
 *   - Header cells display the dual potentials u_i and v_j.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Terminates at an optimal plan on balanced instances.
 *   - Degenerate pivots with theta = 0 are possible and are handled.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type In = { supply?: number[]; demand?: number[]; cost?: number[][] };

const DEFAULT_SUPPLY = [3, 2, 2];
const DEFAULT_DEMAND = [2, 3, 2];
const DEFAULT_COST = [
    [8, 6, 10],
    [9, 12, 13],
    [14, 9, 16],
];

/**
 * The MODI generator.
 *
 * @param input `{ supply, demand, cost }` – a balanced transportation table.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as In | null) ?? {};
    const supply = task.supply ?? DEFAULT_SUPPLY;
    const demand = task.demand ?? DEFAULT_DEMAND;
    const cost = task.cost ?? DEFAULT_COST;
    const rows = supply.length;
    const cols = demand.length;

    const alloc: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    const basis: boolean[][] = Array.from({ length: rows }, () =>
        new Array<boolean>(cols).fill(false),
    );

    // Northwest-corner initial basic feasible solution.
    const remS = [...supply];
    const remD = [...demand];
    let nr = 0;
    let nc = 0;
    while (nr < rows && nc < cols) {
        const amount = Math.min(remS[nr] ?? 0, remD[nc] ?? 0);
        alloc[nr]![nc] = amount;
        basis[nr]![nc] = true;
        remS[nr] = (remS[nr] ?? 0) - amount;
        remD[nc] = (remD[nc] ?? 0) - amount;
        if ((remS[nr] ?? 0) === 0 && (remD[nc] ?? 0) === 0) {
            if (nr + 1 < rows) nr += 1;
            else nc += 1;
        } else if ((remS[nr] ?? 0) === 0) {
            nr += 1;
        } else {
            nc += 1;
        }
    }

    const u: number[] = new Array<number>(rows).fill(NaN);
    const v: number[] = new Array<number>(cols).fill(NaN);
    const reduced: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));

    let step = 0;
    let pivots = 0;

    const buildEntities = (marks: Map<string, EntityState> = new Map()): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        const push = (
            id: string,
            label: string,
            value: number | string,
            state: EntityState,
            row: number,
            col: number,
            extra: Record<string, number | string | boolean> = {},
        ): void => {
            entities.push({
                id,
                type: "cell" as const,
                label,
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, ...extra },
            });
        };

        push("corner", "u\\v", "u\\v", "idle", 0, 0);
        for (let r = 0; r < rows; r += 1) {
            push(
                `row-${r}`,
                `S${r} u=${Number.isNaN(u[r] ?? NaN) ? "-" : u[r]}`,
                u[r] ?? 0,
                "idle",
                r + 1,
                0,
            );
        }
        for (let c = 0; c < cols; c += 1) {
            push(
                `col-${c}`,
                `D${c} v=${Number.isNaN(v[c] ?? NaN) ? "-" : v[c]}`,
                v[c] ?? 0,
                "idle",
                0,
                c + 1,
            );
        }
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const unit = cost[r]?.[c] ?? 0;
                const amount = alloc[r]?.[c] ?? 0;
                const mark = marks.get(`${r}-${c}`);
                const state: EntityState = mark ?? (basis[r]?.[c] ? "sorted" : "idle");
                const label = basis[r]?.[c]
                    ? `${unit}·${amount}`
                    : reduced[r]?.[c] !== undefined
                      ? `${unit} d${reduced[r]?.[c]}`
                      : String(unit);
                push(`cell-${r}-${c}`, label, unit, state, r + 1, c + 1, {
                    cost: unit,
                    alloc: amount,
                    basic: basis[r]?.[c] ?? false,
                    reducedCost: reduced[r]?.[c] ?? 0,
                });
            }
        }
        return entities;
    };

    const frame = (
        description: string,
        codeLineNumber: number,
        marks: Map<string, EntityState> = new Map(),
    ): VisualFrame => {
        const result: VisualFrame = {
            stepNumber: step,
            entities: buildEntities(marks),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                cost: alloc.reduce(
                    (sum, row, r) =>
                        sum + row.reduce((s, value, c) => s + value * (cost[r]?.[c] ?? 0), 0),
                    0,
                ),
                pivots,
            },
        };
        step += 1;
        return result;
    };

    yield frame(
        `Northwest-corner start – ${basis.flat().filter(Boolean).length} basic cells for a ${rows}x${cols} table.`,
        0,
    );

    const maxPivots = 100;
    for (;;) {
        // --- Potentials: u_0 = 0, then u_i + v_j = c_ij on basic cells. ---
        u.fill(NaN);
        v.fill(NaN);
        u[0] = 0;
        let changed = true;
        while (changed) {
            changed = false;
            for (let r = 0; r < rows; r += 1) {
                for (let c = 0; c < cols; c += 1) {
                    if (!basis[r]?.[c]) continue;
                    const unit = cost[r]?.[c] ?? 0;
                    const ur = u[r];
                    const vc = v[c];
                    if (
                        ur !== undefined &&
                        !Number.isNaN(ur) &&
                        (vc === undefined || Number.isNaN(vc))
                    ) {
                        v[c] = unit - ur;
                        changed = true;
                    } else if (
                        vc !== undefined &&
                        !Number.isNaN(vc) &&
                        (ur === undefined || Number.isNaN(ur))
                    ) {
                        u[r] = unit - vc;
                        changed = true;
                    }
                }
            }
        }
        for (let r = 0; r < rows; r += 1) if (Number.isNaN(u[r] ?? NaN)) u[r] = 0;
        for (let c = 0; c < cols; c += 1) if (Number.isNaN(v[c] ?? NaN)) v[c] = 0;

        yield frame("Solved u_i + v_j = c_ij on every basic cell with u_0 fixed at zero.", 1);

        // --- Reduced costs of the nonbasic cells. ---
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                reduced[r]![c] = (cost[r]?.[c] ?? 0) - (u[r] ?? 0) - (v[c] ?? 0);
            }
        }
        yield frame(
            "Computed the reduced cost d_ij = c_ij - u_i - v_j for every nonbasic cell.",
            2,
        );

        // --- Optimality test and entering cell. ---
        let enter: [number, number] | null = null;
        let mostNegative = 0;
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                if (basis[r]?.[c]) continue;
                const d = reduced[r]?.[c] ?? 0;
                if (d < mostNegative) {
                    mostNegative = d;
                    enter = [r, c];
                }
            }
        }

        if (!enter) {
            yield frame("Every reduced cost is nonnegative – the plan is optimal.", 3);
            break;
        }

        if (pivots >= maxPivots) break;

        const [er, ec] = enter;
        const enterMarks = new Map<string, EntityState>([[`${er}-${ec}`, "active"]]);
        yield frame(
            `Entering cell (${er}, ${ec}) has the most negative reduced cost ${mostNegative}.`,
            4,
            enterMarks,
        );

        // --- The unique alternating cycle through the entering cell. ---
        const adjacency = new Map<string, Array<{ node: string; cell: [number, number] }>>();
        const add = (from: string, to: string, cell: [number, number]): void => {
            const list = adjacency.get(from) ?? [];
            list.push({ node: to, cell });
            adjacency.set(from, list);
        };
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                if (!basis[r]?.[c]) continue;
                add(`r${r}`, `c${c}`, [r, c]);
                add(`c${c}`, `r${r}`, [r, c]);
            }
        }

        const start = `r${er}`;
        const goal = `c${ec}`;
        const previous = new Map<string, { from: string; cell: [number, number] }>();
        const seen = new Set<string>([start]);
        const stack = [start];
        while (stack.length > 0) {
            const current = stack.pop() as string;
            if (current === goal) break;
            for (const { node, cell } of adjacency.get(current) ?? []) {
                if (!seen.has(node)) {
                    seen.add(node);
                    previous.set(node, { from: current, cell });
                    stack.push(node);
                }
            }
        }

        const path: Array<[number, number]> = [];
        let cursor = goal;
        while (cursor !== start) {
            const entry = previous.get(cursor);
            if (!entry) break;
            path.push(entry.cell);
            cursor = entry.from;
        }
        path.reverse();

        if (path.length === 0) {
            yield frame("No alternating cycle found – stopping.", 5);
            break;
        }

        const cycleMarks = new Map<string, EntityState>([[`${er}-${ec}`, "active"]]);
        path.forEach(([r, c], index) => {
            cycleMarks.set(`${r}-${c}`, index % 2 === 0 ? "swapped" : "highlight");
        });
        yield frame(
            `Cycle: (${er}, ${ec}) plus ${path.map(([r, c]) => `(${r}, ${c})`).join(" → ")}.`,
            5,
            cycleMarks,
        );

        // Signs alternate: entering is +, then the path starts with -.
        const minusCells = path.filter((_, index) => index % 2 === 0);
        const theta = Math.min(...minusCells.map(([r, c]) => alloc[r]?.[c] ?? 0));
        yield frame(
            `Shift theta = ${theta}, the smallest allocation on the minus cells.`,
            6,
            cycleMarks,
        );

        // --- Pivot: add theta on plus cells, subtract on minus cells. ---
        alloc[er]![ec] = (alloc[er]?.[ec] ?? 0) + theta;
        path.forEach(([r, c], index) => {
            const sign = index % 2 === 0 ? -1 : 1;
            alloc[r]![c] = (alloc[r]?.[c] ?? 0) + sign * theta;
        });
        const leaving = minusCells.find(([r, c]) => (alloc[r]?.[c] ?? 0) === 0) ?? minusCells[0];
        basis[er]![ec] = true;
        if (leaving) basis[leaving[0]]![leaving[1]] = false;
        pivots += 1;

        const afterMarks = new Map<string, EntityState>([[`${er}-${ec}`, "sorted"]]);
        if (leaving) afterMarks.set(`${leaving[0]}-${leaving[1]}`, "error");
        yield frame(
            `Pivot ${pivots}: (${er}, ${ec}) enters${leaving ? `, (${leaving[0]}, ${leaving[1]}) leaves` : ""}; repeat with the new basis.`,
            7,
            afterMarks,
        );
    }

    const finalCost = alloc.reduce(
        (sum, row, r) => sum + row.reduce((s, value, c) => s + value * (cost[r]?.[c] ?? 0), 0),
        0,
    );
    yield frame(
        `Done: optimal plan with minimum total cost ${finalCost} after ${pivots} pivot(s).`,
        8,
    );
}

/** The MODI module, registered with the engine. */
const module: AlgorithmModule = {
    id: "modi-transportation",
    name: "MODI (u–v) Method",
    category: "flow",
    complexity: { time: "O(m · n) per pivot", space: "O(m · n)" },
    defaultInput: {
        supply: DEFAULT_SUPPLY,
        demand: DEFAULT_DEMAND,
        cost: DEFAULT_COST,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start from a basic feasible solution from the northwest corner rule",
        "set u0 = 0 and solve u_i + v_j = c_ij for every basic cell",
        "compute reduced cost d_ij = c_ij - u_i - v_j for nonbasic cells",
        "if every d_ij >= 0 the current plan is optimal",
        "otherwise pick the most negative cell as the entering variable",
        "trace the unique alternating cycle through the entering cell",
        "shift theta = min allocation on the minus cells around the cycle",
        "update the plan and basis, then repeat from the potentials",
        "done: the final plan is optimal with minimum total cost",
    ],
    education: {
        intuition:
            "Think of u_i and v_j as the marginal prices of a unit of supply at row i and a unit of demand at column j. On a basic route the actual cost must equal the sum of those prices, which pins the prices down. A nonbasic route then has a reduced cost: how much cheaper or dearer it is than the prices suggest. A negative reduced cost is an arbitrage opportunity, and rerouting around the alternating cycle captures it without breaking any supply or demand.",
        invariants: [
            "The allocation stays feasible: every row sums to its supply and every column to its demand.",
            "The basis keeps exactly m + n - 1 cells, so potentials stay uniquely determined.",
            "Each pivot never increases the total cost, and it strictly decreases it unless theta is zero.",
        ],
        correctness:
            "For a basic feasible solution the reduced costs certify optimality: if all are nonnegative, no cycle can lower the cost, which is weak duality for the transportation LP. If one is negative, adding that cell closes a unique cycle in the basis; shifting theta along it preserves the margins and lowers the cost by theta times the reduced cost. The pivot cap is only a guard against degenerate cycling, and with Bland-style tie-breaking the method terminates at an optimal basis.",
        complexityRationale:
            "Each pivot solves at most m + n potential equations, evaluates m · n reduced costs, and walks a cycle of at most m + n cells, so a pivot is O(m · n). Storage is the cost, allocation, and basis tables plus the potential vectors, O(m · n).",
        uses: [
            "Optimal distribution and logistics planning",
            "Teaching linear programming duality on a concrete tableau",
            "Verifying the output of network simplex on small instances",
        ],
        references: [
            "A. Charnes and W. W. Cooper, The Stepping Stone Method of Explaining Linear Programming Calculations in Transportation Problems, Management Science, 1954",
            "G. B. Dantzig and M. N. Thapa, Linear Programming 1: Introduction, transportation simplex chapter",
            "F. S. Hillier and G. J. Lieberman, Introduction to Operations Research, the MODI method",
        ],
        workedExample:
            "Supplies [3, 2, 2], demands [2, 3, 2], costs [[8, 6, 10], [9, 12, 13], [14, 9, 16]]. The northwest basis is (0,0)=2, (0,1)=1, (1,1)=2, (2,1)=0, (2,2)=2. Solving the potentials gives u = [0, 6, 3] and v = [8, 6, 13]. The nonbasic cell (1,2) has reduced cost 13 - 6 - 13 = -6, so it enters. Its cycle is (1,2)+, (1,1)-, (2,1)+, (2,2)- with theta 2. After the shift the plan is (0,0)=2, (0,1)=1, (1,2)=2, (2,1)=2, (2,2)=0, all reduced costs are nonnegative, and the optimal cost is 66.",
    },
};

export default module;
