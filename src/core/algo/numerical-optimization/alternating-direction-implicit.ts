/**
 * alternating-direction-implicit.ts - Alternating Direction Implicit Solver
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * ADI solves a two-dimensional elliptic or parabolic problem by alternating two
 * half steps. In the first half step each row is treated implicitly while the
 * columns stay explicit, so every row is an independent tridiagonal system. In
 * the second half step the roles trade: each column is implicit. For the
 * Laplace equation this is the Peaceman-Rachford splitting, and with a positive
 * acceleration parameter rho it converges to the discrete solution. Each half
 * step costs O(n^2) because the tridiagonal solves are linear in the number of
 * unknowns on a line.
 *
 * This is a small exact floating-point simulation on a square grid with fixed
 * Dirichlet boundaries. It does not model irregular domains, adaptive grids,
 * or the optimal choice of rho.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n^2)
 *   Space: O(n^2) for the grid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid shows the current value at every cell.
 *   - The row being solved is yellow during the row sweep and the column being
 *     solved is yellow during the column sweep.
 *   - Boundary cells are green because they never change.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface AdiInput {
    n?: number;
    iterations?: number;
    rho?: number;
}

/** Solve a tridiagonal system with the Thomas algorithm. */
function solveTridiagonal(
    lower: number[],
    diagonal: number[],
    upper: number[],
    right: number[],
): number[] {
    const size = right.length;
    const c = new Array<number>(size).fill(0);
    const d = new Array<number>(size).fill(0);
    c[0] = (upper[0] ?? 0) / (diagonal[0] ?? 1);
    d[0] = (right[0] ?? 0) / (diagonal[0] ?? 1);
    for (let i = 1; i < size; i += 1) {
        const pivot = (diagonal[i] ?? 1) - (lower[i] ?? 0) * (c[i - 1] ?? 0);
        c[i] = (upper[i] ?? 0) / pivot;
        d[i] = ((right[i] ?? 0) - (lower[i] ?? 0) * (d[i - 1] ?? 0)) / pivot;
    }
    const solution = new Array<number>(size).fill(0);
    solution[size - 1] = d[size - 1] ?? 0;
    for (let i = size - 2; i >= 0; i -= 1) {
        solution[i] = (d[i] ?? 0) - (c[i] ?? 0) * (solution[i + 1] ?? 0);
    }
    return solution;
}

function makeCells(
    grid: number[][],
    activeRow: number,
    activeCol: number,
    horizontal: boolean,
    size: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < size; i += 1) {
        for (let j = 0; j < size; j += 1) {
            const boundary = i === 0 || j === 0 || i === size - 1 || j === size - 1;
            let state: EntityState = "idle";
            if (boundary) {
                state = "sorted";
            } else if (horizontal && i === activeRow) {
                state = "comparing";
            } else if (!horizontal && j === activeCol) {
                state = "comparing";
            }
            entities.push({
                id: `cell-${i}-${j}`,
                type: "cell",
                label: (grid[i]?.[j] ?? 0).toFixed(2),
                value: grid[i]?.[j] ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col: j, boundary: boundary ? 1 : 0 },
            });
        }
    }
    return entities;
}

/** The ADI generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as AdiInput | null) ?? {};
    const interior = Math.max(2, Math.min(6, Math.floor(Number(task.n ?? 4)) || 4));
    const size = interior + 2;
    const h = 1 / (size - 1);
    const rho = Math.max(1e-6, Number(task.rho ?? h * h) || h * h);
    const iterations = Math.max(1, Math.min(40, Math.floor(Number(task.iterations ?? 12)) || 12));
    const tolerance = 1e-9;

    const grid: number[][] = Array.from({ length: size }, () => new Array<number>(size).fill(0));
    for (let i = 0; i < size; i += 1) {
        for (let j = 0; j < size; j += 1) {
            const boundary = i === 0 || j === 0 || i === size - 1 || j === size - 1;
            if (boundary) {
                grid[i]![j] = i * h * (j * h);
            }
        }
    }

    const scale = rho / (h * h);
    let step = 0;

    const residual = (): number => {
        let worst = 0;
        for (let i = 1; i < size - 1; i += 1) {
            for (let j = 1; j < size - 1; j += 1) {
                const laplacian =
                    (4 * (grid[i]?.[j] ?? 0) -
                        (grid[i]?.[j - 1] ?? 0) -
                        (grid[i]?.[j + 1] ?? 0) -
                        (grid[i - 1]?.[j] ?? 0) -
                        (grid[i + 1]?.[j] ?? 0)) /
                    (h * h);
                worst = Math.max(worst, Math.abs(laplacian));
            }
        }
        return worst;
    };

    const emit = (
        description: string,
        codeLine: number,
        activeRow: number,
        activeCol: number,
        horizontal: boolean,
        iteration: number,
        currentResidual: number,
    ) => ({
        stepNumber: step++,
        entities: makeCells(grid, activeRow, activeCol, horizontal, size),
        edges: [],
        description,
        codeLineNumber: codeLine,
        layout: "grid" as const,
        meta: {
            rows: size,
            cols: size,
            n: interior,
            h,
            rho,
            iteration,
            residual: currentResidual,
            tolerance,
            done: false,
        },
    });

    let currentResidual = residual();
    yield emit(
        `Boundary is x*y; the ${interior} by ${interior} interior starts at zero.`,
        0,
        -1,
        -1,
        true,
        0,
        currentResidual,
    );
    yield emit(
        `Acceleration parameter rho = ${rho.toFixed(6)} chosen.`,
        1,
        -1,
        -1,
        true,
        0,
        currentResidual,
    );

    let converged = false;
    let used = 0;
    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        used = iteration;
        yield emit(
            `Iteration ${iteration} begins with residual ${currentResidual.toExponential(2)}.`,
            2,
            -1,
            -1,
            true,
            iteration,
            currentResidual,
        );

        for (let i = 1; i < size - 1; i += 1) {
            const lower = new Array<number>(interior).fill(0);
            const diagonal = new Array<number>(interior).fill(0);
            const upper = new Array<number>(interior).fill(0);
            const right = new Array<number>(interior).fill(0);
            for (let j = 1; j < size - 1; j += 1) {
                const k = j - 1;
                lower[k] = k === 0 ? 0 : -scale;
                diagonal[k] = 1 + 2 * scale;
                upper[k] = k === interior - 1 ? 0 : -scale;
                right[k] =
                    (grid[i]?.[j] ?? 0) -
                    scale *
                        (2 * (grid[i]?.[j] ?? 0) -
                            (grid[i - 1]?.[j] ?? 0) -
                            (grid[i + 1]?.[j] ?? 0));
            }
            right[0] = (right[0] ?? 0) + scale * (grid[i]?.[0] ?? 0);
            right[interior - 1] = (right[interior - 1] ?? 0) + scale * (grid[i]?.[size - 1] ?? 0);
            const solved = solveTridiagonal(lower, diagonal, upper, right);
            for (let j = 1; j < size - 1; j += 1) {
                grid[i]![j] = solved[j - 1] ?? 0;
            }
            yield emit(
                `Row sweep: row ${i} solved, the rest of the grid is unchanged.`,
                3,
                i,
                -1,
                true,
                iteration,
                currentResidual,
            );
        }

        for (let j = 1; j < size - 1; j += 1) {
            const lower = new Array<number>(interior).fill(0);
            const diagonal = new Array<number>(interior).fill(0);
            const upper = new Array<number>(interior).fill(0);
            const right = new Array<number>(interior).fill(0);
            for (let i = 1; i < size - 1; i += 1) {
                const k = i - 1;
                lower[k] = k === 0 ? 0 : -scale;
                diagonal[k] = 1 + 2 * scale;
                upper[k] = k === interior - 1 ? 0 : -scale;
                right[k] =
                    (grid[i]?.[j] ?? 0) -
                    scale *
                        (2 * (grid[i]?.[j] ?? 0) -
                            (grid[i]?.[j - 1] ?? 0) -
                            (grid[i]?.[j + 1] ?? 0));
            }
            right[0] = (right[0] ?? 0) + scale * (grid[0]?.[j] ?? 0);
            right[interior - 1] = (right[interior - 1] ?? 0) + scale * (grid[size - 1]?.[j] ?? 0);
            const solved = solveTridiagonal(lower, diagonal, upper, right);
            for (let i = 1; i < size - 1; i += 1) {
                grid[i]![j] = solved[i - 1] ?? 0;
            }
            yield emit(
                `Column sweep: column ${j} solved after the row half step.`,
                4,
                -1,
                j,
                false,
                iteration,
                currentResidual,
            );
        }

        currentResidual = residual();
        yield emit(
            `Iteration ${iteration} finished with residual ${currentResidual.toExponential(2)}.`,
            5,
            -1,
            -1,
            true,
            iteration,
            currentResidual,
        );
        const small = currentResidual < tolerance;
        yield emit(
            small
                ? `Residual ${currentResidual.toExponential(2)} is below the tolerance, so the loop stops.`
                : `Residual ${currentResidual.toExponential(2)} is above the tolerance, so another iteration follows.`,
            5,
            -1,
            -1,
            true,
            iteration,
            currentResidual,
        );
        if (small) {
            converged = true;
            break;
        }
    }

    const finalFrame = emit(
        `Final residual ${currentResidual.toExponential(2)} after ${used} iteration(s); converged: ${converged}.`,
        6,
        -1,
        -1,
        true,
        used,
        currentResidual,
    );
    finalFrame.meta.done = true;
    yield finalFrame;
}

/** The ADI module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Solving a two-dimensional grid problem directly is expensive because every unknown is coupled to four neighbors. ADI splits each iteration into two cheaper half steps: first march along rows, solving a one-dimensional problem on each row, then march along columns. Each line is a tridiagonal system, which is fast to solve. Alternating the direction keeps the method stable and lets the error shrink in both directions.",
        invariants: [
            "Boundary values never change because boundary rows and columns are excluded from every solve.",
            "Each half step solves the implicit operator in one direction and applies the explicit operator in the other.",
            "The fixed point of both half steps is the discrete solution of the Laplace equation.",
        ],
        correctness:
            "For the Peaceman-Rachford splitting the two half steps compose to an iteration whose error operator is (I + rho H)^-1 (I - rho V) (I + rho V)^-1 (I - rho H). When H and V commute with eigenvalues mu, the error in each eigenmode is multiplied by ((1 - rho mu_H)(1 - rho mu_V)) / ((1 + rho mu_H)(1 + rho mu_V)), whose magnitude is below one for every positive eigenvalue and every positive rho. The only vector left unchanged is the one with zero error, namely the discrete solution, so the iteration converges to it from any initial guess.",
        complexityRationale:
            "An iteration solves 2(n+2) tridiagonal systems, each of size n, so it does O(n^2) work and touches every grid cell a constant number of times. Over k iterations this is O(k n^2) time, and the grid itself is the only storage, O(n^2).",
        uses: [
            "Solving the heat and Poisson equations on rectangular grids",
            "Option pricing with two underlying factors",
            "A preconditioner or smoother inside larger numerical solvers",
        ],
        references: [
            "Peaceman and Rachford, The Numerical Solution of Parabolic and Elliptic Differential Equations, 1955",
            "Douglas, On the Numerical Integration of u_xx + u_yy = u_t by Implicit Methods, 1955",
            "Thomas, Elliptic Problems in Linear Difference Equations over a Network, 1949",
        ],
        workedExample:
            "Take a 6 by 6 grid with spacing 0.2 and boundary values x*y. The function x*y is harmonic, so the exact discrete solution is the boundary function continued inside. Starting from an interior of zeros, one row sweep and one column sweep already cut the residual sharply, and after a dozen iterations the interior matches x*y to several decimal places.",
    },
    id: "alternating-direction-implicit",
    name: "Alternating Direction Implicit Method",
    category: "numerical-optimization",
    complexity: { time: "O(iterations * n^2)", space: "O(n^2)" },
    defaultInput: { n: 4, iterations: 12, rho: 0.04 },
    visualType: "grid",
    run,
    pseudocode: [
        "set the boundary values and an initial interior guess",
        "choose an acceleration parameter rho",
        "for each iteration",
        "sweep the rows: solve a tridiagonal system along each row",
        "sweep the columns: solve a tridiagonal system along each column",
        "compute the maximum residual of the discrete Laplacian and stop when it is below the tolerance",
        "done: report the grid and the final residual",
    ],
};

export default module;
