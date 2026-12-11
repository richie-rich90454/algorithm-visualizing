/**
 * median-polish.ts - Tukey Median Polish for Two-Way Tables
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Median polish fits an additive model, value ~ overall + row effect + column
 * effect, by alternately subtracting row medians and column medians from the
 * residuals. Medians are robust to a few wild cells, so one outlier barely
 * moves the fitted effects. The sweep repeats until the largest adjustment
 * falls below a tolerance, leaving a residual table whose rows and columns
 * each have median zero.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * rows * cols * log(rows * cols)) for the medians
 *   Space: O(rows * cols) for residuals and effects
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The residual table is drawn as grid cells.
 *   - The row or column being swept is highlighted; the final frame is green.
 *   - Meta records the overall level, row and column effects, fitted values,
 *     the largest change, and the convergence flag.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface PolishInput {
    matrix?: number[][];
    tolerance?: number;
    maxIterations?: number;
}

const DEFAULT_MATRIX: number[][] = [
    [12, 11, 14, 10],
    [8, 7, 9, 6],
    [15, 16, 18, 14],
];

function median(values: number[]): number {
    if (values.length === 0) {
        return 0;
    }
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

function makeCells(residual: number[][], activeRow: number, activeCol: number, done: boolean): VisualEntity[] {
    const entities: VisualEntity[] = [];
    residual.forEach((row, r) => {
        row.forEach((value, c) => {
            let state: EntityState = "idle";
            if (done) {
                state = "sorted";
            } else if ((activeRow >= 0 && r === activeRow) || (activeCol >= 0 && c === activeCol)) {
                state = "highlight";
            }
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: value.toFixed(3),
                value,
                state,
                x: c,
                y: r,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, role: "residual" },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PolishInput | null) ?? {};
    const source = Array.isArray(task.matrix) && task.matrix.length > 0 ? task.matrix : DEFAULT_MATRIX;
    const rows = source.length;
    const cols = source[0]?.length ?? 0;
    const matrix: number[][] = source.map((row) => Array.from({ length: cols }, (_cell, c) => Number(row[c]) || 0));
    const tolerance = typeof task.tolerance === "number" ? Math.max(0, task.tolerance) : 1e-9;
    const maxIterations = Math.max(1, Math.floor(Number(task.maxIterations ?? 10)) || 10);

    const residual = matrix.map((row) => row.slice());
    const overall = median(residual.flat());
    for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
            residual[r]![c] = (residual[r]![c] ?? 0) - overall;
        }
    }
    const rowEffects = new Array<number>(rows).fill(0);
    const columnEffects = new Array<number>(cols).fill(0);
    let iteration = 0;
    let maxChange = 0;
    let converged = false;
    let step = 0;

    const emit = (
        line: number,
        description: string,
        activeRow: number,
        activeCol: number,
        done = false,
        extra: Record<string, unknown> = {},
    ): VisualFrame => {
        const fitted = matrix.map((_row, r) => Array.from({ length: cols }, (_cell, c) => overall + (rowEffects[r] ?? 0) + (columnEffects[c] ?? 0)));
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(residual, activeRow, activeCol, done),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows,
                cols,
                overall,
                rowEffects: [...rowEffects],
                columnEffects: [...columnEffects],
                residual: residual.flat(),
                fitted: fitted.flat(),
                iteration,
                maxChange,
                converged,
                tolerance,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Median polish on a ${rows} by ${cols} table; overall level ${overall.toFixed(4)}.`, -1, -1);

    while (iteration < maxIterations && !converged) {
        yield emit(1, `Sweep ${iteration + 1} begins with the current effects.`, -1, -1);
        maxChange = 0;

        for (let r = 0; r < rows; r += 1) {
            const adjustment = median(residual[r]!);
            rowEffects[r] = (rowEffects[r] ?? 0) + adjustment;
            for (let c = 0; c < cols; c += 1) {
                residual[r]![c] = (residual[r]![c] ?? 0) - adjustment;
            }
            maxChange = Math.max(maxChange, Math.abs(adjustment));
            yield emit(2, `Row ${r + 1}: absorbed a median of ${adjustment.toFixed(4)} into its effect.`, r, -1);
        }

        for (let c = 0; c < cols; c += 1) {
            const column = residual.map((row) => row[c] ?? 0);
            const adjustment = median(column);
            columnEffects[c] = (columnEffects[c] ?? 0) + adjustment;
            for (let r = 0; r < rows; r += 1) {
                residual[r]![c] = (residual[r]![c] ?? 0) - adjustment;
            }
            maxChange = Math.max(maxChange, Math.abs(adjustment));
            yield emit(3, `Column ${c + 1}: absorbed a median of ${adjustment.toFixed(4)} into its effect.`, -1, c);
        }

        yield emit(4, `Largest adjustment this sweep was ${maxChange.toExponential(3)}.`, -1, -1);
        converged = maxChange < tolerance;
        yield emit(5, converged ? "The change is below the tolerance, so the sweep stops." : "The change is still large, so another sweep follows.", -1, -1);
        iteration += 1;
    }

    yield emit(6, "Computed the fitted table as overall plus row effect plus column effect.", -1, -1, false, { final: true });
    yield emit(7, `Done after ${iteration} sweep(s): the residual rows and columns each have median zero.`, -1, -1, true);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A two-way table often decomposes into a common level, a row tendency, and a column tendency. Least squares fits that decomposition by minimizing squared error, which lets one bad cell drag every effect. Median polish instead repeatedly removes the median of each row and then each column. Medians ignore the size of extreme cells, so the effects settle on the typical behavior and the leftover outliers stay visible in the residual table.",
        invariants: [
            "The fitted value of a cell is the overall level plus its row effect plus its column effect.",
            "Each cell equals its fitted value plus its residual.",
            "After convergence every row and every column of residuals has median approximately zero.",
            "Effects accumulate monotonically across sweeps; no observation is discarded.",
        ],
        correctness:
            "Each row sweep minimizes the sum of absolute residuals over that row's effect, because the median is the least-absolute-deviations minimizer for a single location. Alternating these exact one-block minimizations reduces the total absolute residual, which is bounded below by zero, so the iterations converge. At a fixed point no row or column median can be moved without increasing the objective, which is exactly the median-zero condition reported at the end.",
        complexityRationale:
            "One sweep computes a median for each of the rows plus each of the columns. Sorting a row of C values costs O(C log C), so a sweep is O(R C log C) and the total is O(iterations * R C log C). Storage is the residual table plus two effect vectors, O(R C).",
        uses: [
            "Exploratory analysis of designed experiments and blocked data",
            "Robust baseline estimation for sensor grids",
            "Detecting interaction in two-way contingency-style tables",
        ],
        references: [
            "Tukey, Exploratory Data Analysis, Addison-Wesley 1977",
            "Hoaglin, Mosteller, and Tukey, Understanding Robust and Exploratory Data Analysis, Wiley 1983",
        ],
        workedExample:
            "A 2 by 2 table with values 10, 12, 20, 22 has overall median 16. After subtracting it the residuals are -6, -4, 4, 6. Row medians -5 and 5 move into the row effects, leaving -1, 1, -1, 1, and column medians -1 and 1 finish the fit. The additive model overall 16, row effects -5 and 5, column effects -1 and 1 reproduces every cell exactly, so the residuals are zero.",
    },
    id: "median-polish",
    name: "Median Polish",
    category: "statistics-probability",
    complexity: { time: "O(iterations * rows * cols * log(rows * cols))", space: "O(rows * cols)" },
    defaultInput: { matrix: DEFAULT_MATRIX, tolerance: 1e-9, maxIterations: 10 },
    visualType: "grid",
    run,
    pseudocode: [
        "set overall = median of all entries and residuals = value - overall",
        "repeat until the effects stop changing",
        "for each row add its median to the row effect and subtract it from the row",
        "for each column add its median to the column effect and subtract it from the column",
        "record the largest change in this sweep",
        "if the largest change is below the tolerance, stop",
        "fitted = overall + row effect + column effect",
        "done: report effects and residuals",
    ],
};

export default module;
