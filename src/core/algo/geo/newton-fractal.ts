/**
 * newton-fractal.ts - Newton Fractal for z^3 - 1
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Newton's method solves p(z) = 0 by repeatedly replacing z with
 *
 *   z <- z - p(z) / p'(z).
 *
 * For p(z) = z^3 - 1 this is z <- (2 z^3 + 1) / (3 z^2), and the three cube
 * roots of unity are attracting fixed points. Coloring every starting point by
 * the root it reaches produces the Newton fractal, whose boundaries are where
 * the outcome is sensitive to the starting value.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rows * cols * maxIterations)
 *   Space: O(rows * cols) for the grid state
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per starting point.
 *   - Cells converging to the three roots get three distinct states.
 *   - Cells updated in the current iteration are YELLOW; unconverged cells stay gray.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Complex = [number, number];

const ROOTS: Complex[] = [
    [1, 0],
    [-0.5, Math.sqrt(3) / 2],
    [-0.5, -Math.sqrt(3) / 2],
];

function multiply(a: Complex, b: Complex): Complex {
    return [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
}

function divide(a: Complex, b: Complex): Complex {
    const denominator = b[0] * b[0] + b[1] * b[1];
    if (denominator === 0) return [0, 0];
    return [(a[0] * b[0] + a[1] * b[1]) / denominator, (a[1] * b[0] - a[0] * b[1]) / denominator];
}

function nearestRoot(z: Complex): { index: number; distance: number } {
    let index = 0;
    let distance = Number.POSITIVE_INFINITY;
    ROOTS.forEach((root, candidate) => {
        const d = Math.hypot(z[0] - root[0], z[1] - root[1]);
        if (d < distance) {
            distance = d;
            index = candidate;
        }
    });
    return { index, distance };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rows?: number; cols?: number; extent?: number; maxIterations?: number } | null) ?? {};
    const rows =
        typeof task.rows === "number" && Number.isFinite(task.rows) ? Math.max(3, Math.min(15, Math.floor(task.rows))) : 9;
    const cols =
        typeof task.cols === "number" && Number.isFinite(task.cols) ? Math.max(3, Math.min(15, Math.floor(task.cols))) : 9;
    const extent =
        typeof task.extent === "number" && Number.isFinite(task.extent) ? Math.max(0.2, Math.min(3, task.extent)) : 1.5;
    const maxIterations =
        typeof task.maxIterations === "number" && Number.isFinite(task.maxIterations)
            ? Math.max(1, Math.min(40, Math.floor(task.maxIterations)))
            : 20;

    const re: number[][] = [];
    const im: number[][] = [];
    const root: number[][] = [];
    const iterations: number[][] = [];
    const converged: boolean[][] = [];
    for (let row = 0; row < rows; row += 1) {
        re.push([]);
        im.push([]);
        root.push([]);
        iterations.push([]);
        converged.push([]);
        for (let col = 0; col < cols; col += 1) {
            (re[row] as number[]).push(-extent + (2 * extent * col) / (cols - 1));
            (im[row] as number[]).push(extent - (2 * extent * row) / (rows - 1));
            (root[row] as number[]).push(-1);
            (iterations[row] as number[]).push(0);
            (converged[row] as boolean[]).push(false);
        }
    }
    let step = 0;

    const makeCells = (activeIteration: number): VisualEntity[] => {
        const cells: VisualEntity[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                const isConverged = converged[row]?.[col] ?? false;
                const rootIndex = root[row]?.[col] ?? -1;
                const iteration = iterations[row]?.[col] ?? 0;
                let state: EntityState = "idle";
                if (isConverged) state = rootIndex === 0 ? "sorted" : rootIndex === 1 ? "visited" : "highlight";
                else if (iteration === activeIteration && activeIteration > 0) state = "comparing";
                cells.push({
                    id: `cell-${row}-${col}`,
                    type: "cell" as const,
                    label: isConverged ? `${rootIndex}` : iteration > 0 ? `${iteration}` : ".",
                    value: isConverged ? rootIndex : iteration,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row,
                        col,
                        re: re[row]?.[col] ?? 0,
                        im: im[row]?.[col] ?? 0,
                        root: rootIndex,
                        iterations: iteration,
                        converged: isConverged,
                    },
                });
            }
        }
        return cells;
    };

    const frame = (line: number, description: string, activeIteration: number, meta: Record<string, number | string> = {}): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(activeIteration),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            rows,
            cols,
            maxIterations,
            converged: converged.flat().filter(Boolean).length,
            ...meta,
        },
    });

    yield frame(0, `Newton fractal on a ${rows} x ${cols} grid over [-${extent}, ${extent}].`, 0);
    yield frame(1, "Map every cell to a complex starting value z = x + i y.", 0);

    for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
        let active = 0;
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                if (converged[row]?.[col]) continue;
                active += 1;
                const z: Complex = [re[row]?.[col] ?? 0, im[row]?.[col] ?? 0];
                const square = multiply(z, z);
                const cube = multiply(square, z);
                const p: Complex = [cube[0] - 1, cube[1]];
                const derivative: Complex = [3 * square[0], 3 * square[1]];
                const delta = divide(p, derivative);
                (re[row] as number[])[col] = z[0] - delta[0];
                (im[row] as number[])[col] = z[1] - delta[1];
                (iterations[row] as number[])[col] = iteration;
                const next: Complex = [re[row]?.[col] ?? 0, im[row]?.[col] ?? 0];
                const near = nearestRoot(next);
                if (near.distance < 1e-6) {
                    (root[row] as number[])[col] = near.index;
                    (converged[row] as boolean[])[col] = true;
                }
            }
        }
        yield frame(2, `Iteration ${iteration}: continue with ${active} cell(s).`, iteration);
        yield frame(3, "Evaluate p(z) = z^3 - 1 and p'(z) = 3 z^2 for every active cell.", iteration);
        yield frame(4, "Update z <- z - p(z)/p'(z).", iteration);
        yield frame(5, `Check which cells are within 1e-6 of a root; ${converged.flat().filter(Boolean).length} have converged.`, iteration);
        if (converged.flat().every(Boolean)) break;
    }

    const counts = [0, 0, 0];
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            const index = root[row]?.[col] ?? -1;
            if (index >= 0 && index < counts.length) (counts[index] as number) += 1;
        }
    }
    yield frame(6, `Classify each cell by its nearest root: ${counts.join(", ")}.`, maxIterations, {
        rootCounts: counts.join(","),
    });
    yield frame(7, `Done: ${counts.reduce((total, value) => total + value, 0)} of ${rows * cols} cells converged.`, maxIterations, {
        answer: counts.reduce((total, value) => total + value, 0),
    });
}

const module: AlgorithmModule = {
    id: "newton-fractal",
    name: "Newton Fractal",
    category: "geometry",
    complexity: { time: "O(rows·cols·iterations)", space: "O(rows·cols)" },
    defaultInput: { rows: 9, cols: 9, extent: 1.5, maxIterations: 20 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the grid extent and the iteration limit",
        "map each cell to a complex number z <- x + i y",
        "for iteration k from 1 to maxIterations",
        "evaluate p(z) <- z^3 - 1 and p'(z) <- 3 z^2",
        "update z <- z - p(z)/p'(z)",
        "stop a cell once it is close to a root",
        "record which root each cell converged to, or mark it unconverged",
        "done: color cells by root and by the number of iterations",
    ],
    education: {
        intuition:
            "Newton's method slides downhill on the tangent of a function, and near a simple root it converges very fast. Which root you fall into depends on where you start, and the boundaries between basins are fractal: an arbitrarily small change of starting point can send you to a different root. Coloring the plane by destination exposes those boundaries.",
        invariants: [
            "A converged cell is within 1e-6 of one of the three cube roots of unity.",
            "Once a cell converges it is never updated again.",
            "The reported iteration count is the number of updates applied to that cell.",
        ],
        correctness:
            "For p(z) = z^3 - 1 the Newton update is z - (z^3 - 1)/(3 z^2), which is exactly the formula applied in the loop. Near a simple root the derivative is nonzero, so the update is well defined and converges quadratically. Classifying a converged value by the nearest root is exact up to the stated tolerance, and cells that reach no root within the limit are honestly reported as unconverged.",
        complexityRationale:
            "There are rows * cols cells and each is updated at most maxIterations times, with constant-cost complex arithmetic per update. The grid state stores five arrays of that size, so space is O(rows * cols).",
        uses: [
            "Visualizing basins of attraction in numerical analysis",
            "Generating artistic fractal textures",
            "Testing root finders and polynomial condition numbers",
        ],
        references: [
            "Peitgen and Richter, The Beauty of Fractals, Springer, 1986",
            "Sauer, Numerical Analysis, Pearson, Chapter on Newton's method",
            "Hubbard, Schleicher, and Sutherland, How to find all roots of complex polynomials by Newton's method, Inventiones Mathematicae 146 (2001)",
        ],
        workedExample:
            "Starting at z = 1 converges immediately to the root 1. Starting near the origin can jump wildly for several steps before settling, and starting exactly at z = 0 has p'(0) = 0, so the cell is left unconverged. The three basin boundaries meet near the origin, which is why the picture shows a triply split boundary.",
    },
};

export default module;
