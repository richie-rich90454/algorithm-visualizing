/**
 * vogel-approximation.ts – Vogel's Approximation Method (Transportation Problem)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Builds a good starting shipment plan for the balanced transportation problem
 * without solving it exactly. At every step each open row and column gets a
 * penalty: the difference between its two cheapest open cells. The line with
 * the largest penalty is the one where a bad choice would hurt most, so the
 * method fills its cheapest cell with as much as possible and then crosses out
 * whichever of the row or column runs out. The result is feasible and usually
 * within a few percent of optimal, which is why it is the standard warm start
 * for the transportation simplex.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((m + n) · m · n) – up to m + n rounds, each rescanning the table
 *   Space: O(m · n) for the cost table and the allocation matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row and column headers show the remaining supply and demand.
 *   - The chosen line is YELLOW (comparing), the allocated cell is GREEN.
 *   - Crossed-out headers are GREY (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Greedy on penalties, not on raw cost.
 *   - Feasible by construction whenever total supply equals total demand.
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
 * The Vogel approximation generator.
 *
 * @param input `{ supply, demand, cost }` – supplies, demands, and unit costs.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as In | null) ?? {};
    const supply = task.supply ?? DEFAULT_SUPPLY;
    const demand = task.demand ?? DEFAULT_DEMAND;
    const cost = task.cost ?? DEFAULT_COST;
    const rows = supply.length;
    const cols = demand.length;

    const remS = [...supply];
    const remD = [...demand];
    const alloc: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    const openR = new Array<boolean>(rows).fill(true);
    const openC = new Array<boolean>(cols).fill(true);
    let total = 0;
    let step = 0;

    const buildEntities = (
        opts: {
            activeRow?: number;
            activeCol?: number;
            activeCell?: [number, number];
            flashCell?: [number, number];
        } = {},
    ): VisualEntity[] => {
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

        push("corner", "S\\D", "S\\D", "idle", 0, 0);
        for (let r = 0; r < rows; r += 1) {
            const state: EntityState = !openR[r]
                ? "visited"
                : opts.activeRow === r
                  ? "comparing"
                  : "idle";
            push(`row-${r}`, `S${r}:${remS[r] ?? 0}`, remS[r] ?? 0, state, r + 1, 0);
        }
        for (let c = 0; c < cols; c += 1) {
            const state: EntityState = !openC[c]
                ? "visited"
                : opts.activeCol === c
                  ? "comparing"
                  : "idle";
            push(`col-${c}`, `D${c}:${remD[c] ?? 0}`, remD[c] ?? 0, state, 0, c + 1);
        }
        for (let r = 0; r < rows; r += 1) {
            for (let c = 0; c < cols; c += 1) {
                const amount = alloc[r]?.[c] ?? 0;
                const unit = cost[r]?.[c] ?? 0;
                const active = opts.activeCell?.[0] === r && opts.activeCell?.[1] === c;
                const flash = opts.flashCell?.[0] === r && opts.flashCell?.[1] === c;
                const state: EntityState = active
                    ? "active"
                    : flash
                      ? "sorted"
                      : amount > 0
                        ? "sorted"
                        : "idle";
                push(
                    `cell-${r}-${c}`,
                    amount > 0 ? `${unit}/${amount}` : String(unit),
                    unit,
                    state,
                    r + 1,
                    c + 1,
                    { cost: unit, alloc: amount },
                );
            }
        }
        return entities;
    };

    const frame = (
        description: string,
        codeLineNumber: number,
        opts: Parameters<typeof buildEntities>[0] = {},
    ): VisualFrame => {
        const result: VisualFrame = {
            stepNumber: step,
            entities: buildEntities(opts),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                totalCost: total,
                openRows: openR.filter(Boolean).length,
                openColumns: openC.filter(Boolean).length,
            },
        };
        step += 1;
        return result;
    };

    /** Penalty of one line: second cheapest open cost minus cheapest open cost. */
    const penaltyFor = (
        costs: number[],
        open: boolean[],
    ): { penalty: number; bestIndex: number } | null => {
        let best = Infinity;
        let second = Infinity;
        let bestIndex = -1;
        for (let i = 0; i < costs.length; i += 1) {
            if (!open[i]) continue;
            const value = costs[i] ?? Infinity;
            if (value < best) {
                second = best;
                best = value;
                bestIndex = i;
            } else if (value < second) {
                second = value;
            }
        }
        if (bestIndex < 0) return null;
        return { penalty: Number.isFinite(second) ? second - best : best, bestIndex };
    };

    yield frame(
        `Transportation table ${rows}x${cols} – supply [${supply.join(", ")}], demand [${demand.join(", ")}].`,
        0,
    );

    while (openR.some(Boolean) && openC.some(Boolean)) {
        // Line penalties.
        let chosen: { kind: "row" | "col"; index: number; cell: number; penalty: number } | null =
            null;
        for (let r = 0; r < rows; r += 1) {
            if (!openR[r]) continue;
            const p = penaltyFor(cost[r] ?? [], openC);
            if (p && (!chosen || p.penalty > chosen.penalty)) {
                chosen = { kind: "row", index: r, cell: p.bestIndex, penalty: p.penalty };
            }
        }
        for (let c = 0; c < cols; c += 1) {
            if (!openC[c]) continue;
            const p = penaltyFor(
                cost.map((row) => row[c] ?? Infinity),
                openR,
            );
            if (p && (!chosen || p.penalty > chosen.penalty)) {
                chosen = { kind: "col", index: c, cell: p.bestIndex, penalty: p.penalty };
            }
        }
        if (!chosen) break;

        const r = chosen.kind === "row" ? chosen.index : chosen.cell;
        const c = chosen.kind === "row" ? chosen.cell : chosen.index;

        yield frame(
            `Penalties computed: largest is ${chosen.penalty} on ${chosen.kind === "row" ? `row S${r}` : `column D${c}`}.`,
            1,
        );
        yield frame(
            `Select ${chosen.kind === "row" ? `row S${r}` : `column D${c}`} – cheapest open cell is (${r}, ${c}) with cost ${cost[r]?.[c] ?? 0}.`,
            2,
            chosen.kind === "row"
                ? { activeRow: r, activeCell: [r, c] }
                : { activeCol: c, activeCell: [r, c] },
        );

        const amount = Math.min(remS[r] ?? 0, remD[c] ?? 0);
        alloc[r]![c] = (alloc[r]?.[c] ?? 0) + amount;
        total += amount * (cost[r]?.[c] ?? 0);
        yield frame(
            `Allocate ${amount} units to (${r}, ${c}) at unit cost ${cost[r]?.[c] ?? 0}.`,
            3,
            { flashCell: [r, c] },
        );

        remS[r] = (remS[r] ?? 0) - amount;
        remD[c] = (remD[c] ?? 0) - amount;
        yield frame(
            `After shipping: row S${r} has ${remS[r] ?? 0} left, column D${c} has ${remD[c] ?? 0} left, running cost ${total}.`,
            4,
            { activeCell: [r, c] },
        );

        if ((remS[r] ?? 0) === 0) openR[r] = false;
        if ((remD[c] ?? 0) === 0) openC[c] = false;
        yield frame(
            `Cross out ${[(remS[r] ?? 0) === 0 ? `row S${r}` : "", (remD[c] ?? 0) === 0 ? `column D${c}` : ""].filter(Boolean).join(" and ") || "nothing"} – its remainder is zero.`,
            5,
            { activeCell: [r, c] },
        );

        yield frame(
            openR.some(Boolean) && openC.some(Boolean)
                ? `Loop check: ${openR.filter(Boolean).length} row(s) and ${openC.filter(Boolean).length} column(s) remain – repeat.`
                : "Loop check: no open row-column pair remains – stop.",
            6,
        );
    }

    yield frame(
        `Done: feasible plan with total cost ${total} across ${alloc.flat().filter((v) => v > 0).length} used routes.`,
        7,
    );
}

/** The Vogel approximation module, registered with the engine. */
const module: AlgorithmModule = {
    id: "vogel-approximation",
    name: "Vogel's Approximation Method",
    category: "flow",
    complexity: { time: "O((m + n) · m · n)", space: "O(m · n)" },
    defaultInput: {
        supply: DEFAULT_SUPPLY,
        demand: DEFAULT_DEMAND,
        cost: DEFAULT_COST,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start: read supplies, demands, and the unit cost matrix",
        "compute each open row and column penalty: second cheapest minus cheapest",
        "select the line with the largest penalty, rows before columns on ties",
        "allocate min(remaining supply, remaining demand) to its cheapest cell",
        "subtract the allocation from that row's supply and that column's demand",
        "cross out a row or column once its remainder reaches zero",
        "repeat while at least one row and one column stay open",
        "done: the allocation is feasible and its total cost is reported",
    ],
    education: {
        intuition:
            "Vogel's method chooses where to ship by looking at regret rather than raw cost. For every open row and column it measures the penalty of ignoring that line's cheapest cell, then fills the cell of the line with the largest penalty. Shipping there first avoids the expensive fallback that a naive cheapest-cell rule would create later.",
        invariants: [
            "Every allocation is nonnegative and never exceeds the remaining supply or demand.",
            "The sum of remaining supplies always equals the sum of remaining demands.",
            "A row or column is crossed out only when its remainder is exactly zero.",
        ],
        correctness:
            "Each allocation reduces either a remaining supply or a remaining demand to zero, so at most m + n - 1 allocations are made and the loop terminates. When it stops, every unit of supply has been shipped and every demand is met, so the plan is feasible. Feasibility is all the method guarantees: it is a heuristic, and its cost can exceed the optimum.",
        complexityRationale:
            "There are at most m + n rounds. Each round scans every open row and column, which is O(m · n) work, so the total is O((m + n) · m · n). The cost table and allocation matrix each need O(m · n) space.",
        uses: [
            "Warm-starting the transportation simplex or network simplex",
            "Fast logistics planning when an exact optimum is not required",
            "Classroom comparison of greedy rules for the transportation problem",
        ],
        references: [
            "W. R. Vogel, A Practical Solution of the Transportation Problem, Operations Research, 1958",
            "G. B. Dantzig and M. N. Thapa, Linear Programming 1: Introduction, transportation chapter",
            "F. S. Hillier and G. J. Lieberman, Introduction to Operations Research, transportation models",
        ],
        workedExample:
            "Supplies [3, 2], demands [2, 3], costs [[1, 3], [2, 1]]. Row penalties are 2 and 1, column penalties are 1 and 2. The largest penalty 2 ties between row 0 and column 1; rows win, so ship 2 to cell (0, 0). Column 0 is crossed out. Now row 0 has penalty 2 for its only cell and column 1 has penalty 2; the row is chosen first and ships its last unit to (0, 1). Column 1 still needs 2, so row 1 ships both units to (1, 1). Total cost is 2·1 + 1·3 + 2·1 = 7, which happens to be optimal here.",
    },
};

export default module;
