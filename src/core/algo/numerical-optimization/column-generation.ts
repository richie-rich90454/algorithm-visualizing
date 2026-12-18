/**
 * column-generation.ts - Column Generation for a Cutting-Stock Linear Program
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A cutting-stock problem asks how many rolls of raw material are needed to
 * satisfy demands for shorter items. Every feasible cutting pattern is a
 * column of the master linear program, and there can be exponentially many.
 * Column generation solves a master restricted to a few patterns, reads the
 * dual price of each demand from that small solve, and asks the pricing
 * subproblem for the pattern with the best price. If no pattern beats a unit
 * cost the restricted solution is already optimal; otherwise the pattern is
 * added and the master is solved again.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k * (m^3 * C(c, m) + P * m)) for k rounds, m demands, c columns
 *   Space: O(c * m + P * m) for the columns and enumerated patterns
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each row is one pattern in the restricted master: its item counts, its
 *     current use count x, and its reduced cost.
 *   - The row solved or priced in the current frame is highlighted.
 *   - A negative reduced cost is painted as a pivot candidate.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ColumnGenerationInput {
    stock?: number;
    items?: number[];
    demands?: number[];
}

interface MasterSolution {
    basis: number[];
    x: number[];
    objective: number;
    duals: number[];
}

const defaultStock = 10;
const defaultItems = [6, 4, 3];
const defaultDemands = [2, 3, 4];
const EPS = 1e-9;

/** Enumerate every nonzero cutting pattern that fits in one stock length. */
function enumeratePatterns(items: number[], stock: number): number[][] {
    const patterns: number[][] = [];
    const counts = new Array(items.length).fill(0);
    // shortcut: pattern space grows with stock/item ratios, cap the enumeration so a large
    // stock cannot stall the demo; upgrade to a knapsack pricing oracle if full coverage matters.
    const limit = 50_000;
    const walk = (index: number, remaining: number): void => {
        if (patterns.length >= limit) {
            return;
        }
        if (index === items.length) {
            if (counts.some((count) => count > 0)) {
                patterns.push([...counts]);
            }
            return;
        }
        const length = items[index]!;
        const most = length > 0 ? Math.floor(remaining / length) : 0;
        for (let count = 0; count <= most; count += 1) {
            counts[index] = count;
            walk(index + 1, remaining - count * length);
            if (patterns.length >= limit) {
                break;
            }
        }
        counts[index] = 0;
    };
    walk(0, stock);
    return patterns;
}

/** Solve a dense square system with partial pivoting, or null if singular. */
function solveSystem(matrix: number[][], rhs: number[]): number[] | null {
    const n = rhs.length;
    const a = matrix.map((row, index) => [...row.slice(0, n), rhs[index] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]![col] ?? 0) > Math.abs(a[pivot]![col] ?? 0)) {
                pivot = row;
            }
        }
        if (Math.abs(a[pivot]![col] ?? 0) < 1e-12) {
            return null;
        }
        [a[col], a[pivot]] = [a[pivot]!, a[col]!];
        const divisor = a[col]![col]!;
        for (let row = col + 1; row < n; row += 1) {
            const factor = (a[row]![col] ?? 0) / divisor;
            for (let k = col; k <= n; k += 1) {
                a[row]![k] = (a[row]![k] ?? 0) - factor * (a[col]![k] ?? 0);
            }
        }
    }
    const solution = new Array(n).fill(0);
    for (let row = n - 1; row >= 0; row -= 1) {
        let value = a[row]![n] ?? 0;
        for (let col = row + 1; col < n; col += 1) {
            value -= (a[row]![col] ?? 0) * (solution[col] ?? 0);
        }
        solution[row] = value / (a[row]![row] ?? 1);
    }
    return solution;
}

/** All index subsets of the requested size, in lexicographic order. */
function combinations(size: number, choose: number): number[][] {
    const result: number[][] = [];
    const current: number[] = [];
    const walk = (start: number): void => {
        if (current.length === choose) {
            result.push([...current]);
            return;
        }
        for (let index = start; index < size; index += 1) {
            current.push(index);
            walk(index + 1);
            current.pop();
        }
    };
    walk(0);
    return result;
}

/** Solve the restricted master by enumerating basic feasible solutions. */
function solveMaster(columns: number[][], demands: number[]): MasterSolution | null {
    const m = demands.length;
    if (m === 0 || columns.length < m) {
        return null;
    }
    let best: MasterSolution | null = null;
    for (const basis of combinations(columns.length, m)) {
        const matrix = Array.from({ length: m }, (_, row) =>
            basis.map((col) => columns[col]![row] ?? 0),
        );
        const x = solveSystem(matrix, demands);
        if (!x || x.some((value) => value < -1e-7)) {
            continue;
        }
        const clamped = x.map((value) => (value < 0 ? 0 : value));
        const objective = clamped.reduce((sum, value) => sum + value, 0);
        if (best && objective > best.objective + EPS) {
            continue;
        }
        if (best && Math.abs(objective - best.objective) <= EPS) {
            const lexicographicallyLater = basis.some(
                (col, index) => col > (best!.basis[index] ?? 0),
            );
            if (lexicographicallyLater) {
                continue;
            }
        }
        const transpose = Array.from({ length: m }, (_, row) =>
            Array.from({ length: m }, (_, col) => matrix[col]![row] ?? 0),
        );
        const duals = solveSystem(transpose, new Array(m).fill(1));
        if (!duals) {
            continue;
        }
        best = { basis, x: clamped, objective, duals };
    }
    return best;
}

/** Key used to tell whether a pattern is already a master column. */
function patternKey(pattern: number[]): string {
    return pattern.join(",");
}

/** Build the pattern grid: item counts, use count, and reduced cost per row. */
function makeCells(
    columns: number[][],
    values: number[],
    reduced: number[],
    active: number,
): VisualEntity[] {
    const m = columns[0]?.length ?? 0;
    const cells: VisualEntity[] = [];
    for (let row = 0; row < columns.length; row += 1) {
        for (let col = 0; col < m + 2; col += 1) {
            const kind = col < m ? "count" : col === m ? "x" : "rc";
            const value =
                kind === "count"
                    ? (columns[row]![col] ?? 0)
                    : kind === "x"
                      ? (values[row] ?? 0)
                      : (reduced[row] ?? 0);
            let state: EntityState = "idle";
            if (row === active) {
                state = "comparing";
            } else if (kind === "rc" && value < -1e-7) {
                state = "pivot";
            } else if (kind === "x" && value > 1e-7) {
                state = "sorted";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: kind === "count" ? String(value) : value.toFixed(3),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, kind },
            });
        }
    }
    return cells;
}

/** The column generation generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ColumnGenerationInput | null) ?? {};
    const stock = typeof task.stock === "number" && task.stock > 0 ? task.stock : defaultStock;
    const rawItems =
        Array.isArray(task.items) &&
        task.items.length > 0 &&
        task.items.every((item) => Number(item) > 0)
            ? task.items.map(Number)
            : [...defaultItems];
    const rawDemands =
        Array.isArray(task.demands) &&
        task.demands.length === rawItems.length &&
        task.demands.every((demand) => Number(demand) >= 0)
            ? task.demands.map((demand) => Math.floor(Number(demand)))
            : Array.from(
                  { length: rawItems.length },
                  (_, index) => defaultDemands[index % defaultDemands.length] ?? 1,
              );
    // shortcut: the master enumerates every basis, so cap items and rounds to keep
    // C(columns, m) bounded; upgrade to a simplex master for larger instances.
    const m = Math.min(5, rawItems.length);
    const items = rawItems.slice(0, m);
    const demands = rawDemands.slice(0, m);
    const patterns = enumeratePatterns(items, stock);
    const columns: number[][] = Array.from({ length: m }, (_, index) => {
        const column = new Array(m).fill(0);
        column[index] = 1;
        return column;
    });
    const present = new Set(columns.map(patternKey));
    let values = new Array(columns.length).fill(0);
    let reduced = new Array(columns.length).fill(0);
    let duals = new Array(m).fill(0);
    let objective = 0;
    let step = 0;
    const base = {
        stock,
        items: items.join(","),
        demands: demands.join(","),
        rows: 0,
        cols: m + 2,
        columns: [] as string[],
        values: [] as number[],
        duals: [] as number[],
        objective: 0,
        iterations: 0,
        bestPattern: "",
        bestValue: 0,
        done: false,
    };
    const snapshot = (
        active: number,
        extra: Record<string, unknown> = {},
    ): VisualFrame["meta"] => ({
        ...base,
        rows: columns.length,
        columns: columns.map((column) => column.join(",")),
        values: [...values],
        duals: [...duals],
        objective,
        ...extra,
    });

    yield {
        stepNumber: step++,
        entities: makeCells(columns, values, reduced, -1),
        edges: [],
        description: `Cutting stock: stock length ${stock}, items [${items.join(", ")}], demands [${demands.join(", ")}]. Start from one single-item pattern per demand.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: snapshot(-1),
    };

    let iterations = 0;
    while (iterations < 20) {
        const master = solveMaster(columns, demands);
        if (!master) {
            yield {
                stepNumber: step++,
                entities: makeCells(columns, values, reduced, -1),
                edges: [],
                description:
                    "The restricted master has no feasible basis; check that demands are nonnegative.",
                codeLineNumber: 1,
                layout: "grid",
                meta: snapshot(-1, { failed: true }),
            };
            break;
        }
        values = new Array(columns.length).fill(0);
        master.basis.forEach((column, index) => {
            values[column] = master.x[index] ?? 0;
        });
        duals = master.duals;
        objective = master.objective;

        yield {
            stepNumber: step++,
            entities: makeCells(columns, values, reduced, -1),
            edges: [],
            description: `Restricted master has ${columns.length} pattern(s) and objective ${objective.toFixed(3)}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: snapshot(-1, { basis: master.basis.join(",") }),
        };

        yield {
            stepNumber: step++,
            entities: makeCells(columns, values, reduced, -1),
            edges: [],
            description: `Demand prices are [${duals.map((price) => price.toFixed(3)).join(", ")}].`,
            codeLineNumber: 2,
            layout: "grid",
            meta: snapshot(-1, { basis: master.basis.join(",") }),
        };

        reduced = columns.map(
            (column) =>
                1 - column.reduce((sum, count, index) => sum + count * (duals[index] ?? 0), 0),
        );
        let bestPattern: number[] | null = null;
        let bestValue = -Infinity;
        let bestIndex = -1;
        for (let index = 0; index < patterns.length; index += 1) {
            const pattern = patterns[index]!;
            if (present.has(patternKey(pattern))) {
                continue;
            }
            const value = pattern.reduce((sum, count, item) => sum + count * (duals[item] ?? 0), 0);
            if (value > bestValue + EPS) {
                bestValue = value;
                bestPattern = pattern;
                bestIndex = index;
            }
        }

        yield {
            stepNumber: step++,
            entities: makeCells(columns, values, reduced, -1),
            edges: [],
            description: bestPattern
                ? `Pricing scanned ${patterns.length} pattern(s); best is (${bestPattern.join(", ")}) with value ${bestValue.toFixed(3)}.`
                : `Pricing scanned ${patterns.length} pattern(s); every one is already a column.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: snapshot(-1, {
                basis: master.basis.join(","),
                bestPattern: bestPattern ? bestPattern.join(",") : "",
                bestValue: Number.isFinite(bestValue) ? bestValue : 0,
            }),
        };

        if (!bestPattern || bestValue <= 1 + 1e-7) {
            yield {
                stepNumber: step++,
                entities: makeCells(columns, values, reduced, -1),
                edges: [],
                description: `Best pattern value ${(Number.isFinite(bestValue) ? bestValue : 1).toFixed(3)} is at most one, so no column can lower the objective: the LP is optimal.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: snapshot(-1, {
                    optimal: true,
                    bestValue: Number.isFinite(bestValue) ? bestValue : 1,
                }),
            };
            break;
        }

        columns.push(bestPattern);
        present.add(patternKey(bestPattern));
        values = [...values, 0];
        reduced = [...reduced, 1 - bestValue];
        iterations += 1;

        yield {
            stepNumber: step++,
            entities: makeCells(columns, values, reduced, columns.length - 1),
            edges: [],
            description: `Add pattern (${bestPattern.join(", ")}) with reduced cost ${(1 - bestValue).toFixed(3)}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: snapshot(columns.length - 1, {
                bestPattern: bestPattern.join(","),
                bestValue,
                iterations,
                patternIndex: bestIndex,
            }),
        };

        yield {
            stepNumber: step++,
            entities: makeCells(columns, values, reduced, columns.length - 1),
            edges: [],
            description: "Return to the master solve with the enlarged column set.",
            codeLineNumber: 6,
            layout: "grid",
            meta: snapshot(columns.length - 1, { iterations }),
        };
    }

    yield {
        stepNumber: step,
        entities: makeCells(columns, values, reduced, -1),
        edges: [],
        description: `Column generation finished with objective ${objective.toFixed(3)} using ${columns.length} pattern(s).`,
        codeLineNumber: 7,
        layout: "grid",
        meta: snapshot(-1, { done: true, iterations }),
    };
}

/** The column generation module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Many linear programs have far too many variables to write down, but each variable is a column and only a handful matter at the optimum. Solve a master that contains only a few columns, look at the prices its constraints assign to each item, and search the whole family for the column those prices would make profitable. Add that one column and repeat. The pricing search is usually far easier than the original program.",
        invariants: [
            "Every restricted master is a relaxation with a subset of the full columns.",
            "Restricted-master objectives never increase from one round to the next.",
            "A column whose reduced cost is nonnegative cannot improve the full master.",
            "When the best reduced cost is nonnegative the restricted optimum is globally optimal.",
        ],
        correctness:
            "Write the full master as minimize one-transpose x subject to A x >= d and x >= 0. The restricted master uses a subset of columns and its optimum is an upper bound on the full optimum for a minimization. Its dual prices y satisfy y >= 0 and, for every column in the restricted set, the reduced cost 1 - y·a is nonnegative. Any full solution is a nonnegative combination of columns, so its objective is at least y·d plus the sum of x_p times each reduced cost. If pricing finds no column with y·a > 1, every reduced cost is nonnegative and the restricted objective y·d equals the full optimum. If it finds one, adding it can only lower or keep the objective, and because there are finitely many patterns the loop terminates.",
        complexityRationale:
            "With m demands and c current columns, enumerating every basis of size m costs O(C(c, m) * m^3) for the linear solves, and pricing scans P patterns at O(m) each. Repeating for k rounds gives O(k * (m^3 * C(c, m) + P * m)) time. The columns, patterns, and working vectors use O(c * m + P * m) space.",
        uses: [
            "Cutting-stock and vehicle-routing planning",
            "Crew and shift scheduling with many legal rosters",
            "Large integer programs solved inside branch-and-price",
        ],
        references: [
            "Dantzig and Wolfe, Decomposition Principle for Linear Programs, Operations Research, 1960",
            "Gilmore and Gomory, A Linear Programming Approach to the Cutting-Stock Problem, Operations Research, 1961",
            "Desaulniers, Desrosiers, and Solomon, Column Generation, Springer, 2005",
        ],
        workedExample:
            "With stock 10, item lengths 6, 4, 3, and demands 2, 3, 4, the master starts with one single-item pattern per demand and objective 9. Prices are all one, so the pattern (0, 0, 3) has value 3 and is added. Re-solving gives a lower objective, and rounds continue until no pattern beats value one. The final restricted objective equals the optimum of the master containing every feasible pattern, which an exhaustive solve can confirm.",
    },
    id: "column-generation",
    name: "Column Generation (Cutting Stock)",
    category: "numerical-optimization",
    complexity: { time: "O(k * (m^3 * C(c, m) + P * m))", space: "O(c * m + P * m)" },
    defaultInput: { stock: defaultStock, items: defaultItems, demands: defaultDemands },
    visualType: "grid",
    run,
    pseudocode: [
        "start with one single-item pattern per item type",
        "solve the restricted master LP over the current columns",
        "read the dual price of each demand constraint",
        "price every pattern by the sum of its item counts times the prices",
        "if the best pattern has value at most one, the LP is optimal; stop",
        "otherwise add the best pattern as a new column",
        "repeat from the master solve with the enlarged column set",
        "done: report the optimal objective and chosen patterns",
    ],
};

export default module;
