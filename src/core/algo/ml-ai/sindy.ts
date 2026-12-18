/**
 * sindy.ts - SINDy: Sparse Identification of Nonlinear Dynamics
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SINDy discovers governing equations from data. Given snapshots of the state
 * and estimated derivatives, it builds a library of candidate terms (constant,
 * linear, quadratic), solves a least-squares problem for the coefficients, and
 * then prunes: any coefficient below a threshold is discarded and the fit is
 * repeated on the survivors. The surviving terms form a sparse, readable model
 * of the dynamics.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(I * n * m^2) for I threshold iterations, n samples, m library terms
 *   Space: O(n * m) for the library matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per library term for each of the two state equations.
 *   - Bars below the threshold turn red before they are removed.
 *   - Surviving coefficients stay green; the final frame reports the model.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const TERMS = ["1", "x", "y", "x^2", "x y", "y^2"];

interface SindyInput {
    system: { a: number; b: number; c: number; d: number };
    dt: number;
    steps: number;
    x0: number;
    y0: number;
    threshold: number;
    iterations: number;
}

/** Solve a dense linear system with partial pivoting. */
function solveLinear(matrix: number[][], rhs: number[]): number[] {
    const n = rhs.length;
    const M = matrix.map((row) => [...row]);
    const b = [...rhs];
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(M[row]![col]!) > Math.abs(M[pivot]![col]!)) pivot = row;
        }
        if (Math.abs(M[pivot]![col]!) < 1e-14) continue;
        [M[col], M[pivot]] = [M[pivot]!, M[col]!];
        [b[col], b[pivot]] = [b[pivot]!, b[col]!];
        for (let row = col + 1; row < n; row += 1) {
            const factor = M[row]![col]! / M[col]![col]!;
            for (let k = col; k < n; k += 1) M[row]![k] = M[row]![k]! - factor * M[col]![k]!;
            b[row] = b[row]! - factor * b[col]!;
        }
    }
    const solution = new Array(n).fill(0);
    for (let row = n - 1; row >= 0; row -= 1) {
        let sum = b[row]!;
        for (let col = row + 1; col < n; col += 1) sum -= M[row]![col]! * solution[col]!;
        solution[row] = Math.abs(M[row]![row]!) < 1e-14 ? 0 : sum / M[row]![row]!;
    }
    return solution;
}

/** Least squares on a subset of library columns, with a tiny ridge term. */
function fitColumns(A: number[][], target: number[], columns: number[]): number[] {
    const m = columns.length;
    const normal: number[][] = Array.from({ length: m }, () => new Array(m).fill(0));
    const rhs = new Array(m).fill(0);
    for (let i = 0; i < A.length; i += 1) {
        for (let p = 0; p < m; p += 1) {
            const ap = A[i]![columns[p]!]!;
            rhs[p] += ap * target[i]!;
            for (let q = 0; q < m; q += 1) normal[p]![q] += ap * A[i]![columns[q]!]!;
        }
    }
    for (let p = 0; p < m; p += 1) normal[p]![p] += 1e-10;
    const solved = solveLinear(normal, rhs);
    const full = new Array(A[0]!.length).fill(0);
    for (let p = 0; p < m; p += 1) full[columns[p]!] = solved[p]!;
    return full;
}

function makeBars(
    coefX: number[],
    coefY: number[],
    flagged: Set<number>,
    threshold: number,
    final: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let group = 0; group < 2; group += 1) {
        const coefficients = group === 0 ? coefX : coefY;
        for (let term = 0; term < TERMS.length; term += 1) {
            const index = group * TERMS.length + term;
            const value = coefficients[term] ?? 0;
            let state: EntityState = Math.abs(value) >= threshold ? "active" : "idle";
            if (flagged.has(index)) state = "error";
            if (final && Math.abs(value) >= threshold) state = "sorted";
            entities.push({
                id: `coef-${group}-${term}`,
                type: "bar" as const,
                label: `${group === 0 ? "dx" : "dy"} ${TERMS[term]}: ${value.toFixed(3)}`,
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: Math.max(4, Math.min(120, Math.abs(value) * 40)),
                metadata: { group, term, termName: TERMS[term] ?? "" },
            });
        }
    }
    return entities;
}

/** The SINDy generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<SindyInput> | null) ?? {};
    const system = task.system ?? { a: -0.5, b: 2, c: -2, d: -0.5 };
    const dt = typeof task.dt === "number" && task.dt > 0 ? task.dt : 0.05;
    const steps =
        typeof task.steps === "number" && task.steps >= 8
            ? Math.min(1000, Math.floor(task.steps))
            : 80;
    const x0 = typeof task.x0 === "number" ? task.x0 : 1;
    const y0 = typeof task.y0 === "number" ? task.y0 : 0;
    const threshold =
        typeof task.threshold === "number" && task.threshold > 0 ? task.threshold : 0.1;
    const iterations =
        typeof task.iterations === "number" && task.iterations >= 1
            ? Math.min(20, Math.floor(task.iterations))
            : 4;

    const xs: number[] = [x0];
    const ys: number[] = [y0];
    // Keep the trajectory finite: an extreme system coefficient makes RK4 overflow.
    const bound = (value: number): number =>
        Number.isFinite(value) ? Math.max(-1e3, Math.min(1e3, value)) : 0;
    const f = (x: number, y: number): [number, number] => [
        system.a * x + system.b * y,
        system.c * x + system.d * y,
    ];
    for (let i = 1; i <= steps; i += 1) {
        const x = xs[i - 1]!;
        const y = ys[i - 1]!;
        const [k1x, k1y] = f(x, y);
        const [k2x, k2y] = f(x + (dt / 2) * k1x, y + (dt / 2) * k1y);
        const [k3x, k3y] = f(x + (dt / 2) * k2x, y + (dt / 2) * k2y);
        const [k4x, k4y] = f(x + dt * k3x, y + dt * k3y);
        xs.push(bound(x + (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x)));
        ys.push(bound(y + (dt / 6) * (k1y + 2 * k2y + 2 * k3y + k4y)));
    }
    const n = xs.length;
    /** Five-point central difference in the interior, one-sided at the ends. */
    const derivative = (values: number[], i: number): number => {
        if (i >= 2 && i <= n - 3) {
            return (
                (-values[i + 2]! + 8 * values[i + 1]! - 8 * values[i - 1]! + values[i - 2]!) /
                (12 * dt)
            );
        }
        if (i === 0) return (values[1]! - values[0]!) / dt;
        if (i === n - 1) return (values[n - 1]! - values[n - 2]!) / dt;
        return (values[i + 1]! - values[i - 1]!) / (2 * dt);
    };
    const dxdt: number[] = xs.map((_, i) => derivative(xs, i));
    const dydt: number[] = ys.map((_, i) => derivative(ys, i));

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars([0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0], new Set(), threshold, false),
        edges: [],
        description: `Collected ${n} snapshots from the system and estimated derivatives by finite differences.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            samples: n,
            dt,
            threshold,
            coefficients: [
                [0, 0, 0, 0, 0, 0],
                [0, 0, 0, 0, 0, 0],
            ],
        },
    };
    step += 1;

    const A: number[][] = xs.map((x, i) => {
        const y = ys[i]!;
        return [1, x, y, x * x, x * y, y * y];
    });
    yield {
        stepNumber: step,
        entities: makeBars([0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0], new Set(), threshold, false),
        edges: [],
        description: `Built the library with terms ${TERMS.join(", ")}; each row has ${TERMS.length} entries.`,
        codeLineNumber: 1,
        layout: "array",
        meta: {
            samples: n,
            terms: TERMS,
            threshold,
            coefficients: [
                [0, 0, 0, 0, 0, 0],
                [0, 0, 0, 0, 0, 0],
            ],
        },
    };
    step += 1;

    const all = TERMS.map((_, index) => index);
    let coefX = fitColumns(A, dxdt, all);
    let coefY = fitColumns(A, dydt, all);
    let activeX = [...all];
    let activeY = [...all];
    for (const [group, coefficients] of [
        [0, coefX],
        [1, coefY],
    ] as Array<[number, number[]]>) {
        yield {
            stepNumber: step,
            entities: makeBars(coefX, coefY, new Set(), threshold, false),
            description: `Initial least squares for ${group === 0 ? "dx/dt" : "dy/dt"}: [${coefficients.map((value) => value.toFixed(3)).join(", ")}].`,
            codeLineNumber: 2,
            layout: "array",
            edges: [],
            meta: { samples: n, target: group, threshold, coefficients: [coefX, coefY] },
        };
        step += 1;
    }

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(coefX, coefY, new Set(), threshold, false),
            edges: [],
            description: `Threshold iteration ${iteration} of ${iterations}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { samples: n, iteration, threshold, coefficients: [coefX, coefY] },
        };
        step += 1;

        for (const group of [0, 1]) {
            const coefficients = group === 0 ? coefX : coefY;
            const active = group === 0 ? activeX : activeY;
            const flagged = new Set<number>();
            for (const term of active) {
                if (Math.abs(coefficients[term] ?? 0) < threshold)
                    flagged.add(group * TERMS.length + term);
            }
            yield {
                stepNumber: step,
                entities: makeBars(coefX, coefY, flagged, threshold, false),
                edges: [],
                description: `${group === 0 ? "dx/dt" : "dy/dt"}: ${flagged.size} coefficient(s) fall below ${threshold} and will be dropped.`,
                codeLineNumber: 4,
                layout: "array",
                meta: {
                    samples: n,
                    iteration,
                    target: group,
                    threshold,
                    dropped: [...flagged].map((index) => TERMS[index % TERMS.length]),
                },
            };
            step += 1;

            const survivors = active.filter(
                (term) => Math.abs(coefficients[term] ?? 0) >= threshold,
            );
            if (survivors.length === 0) survivors.push(0);
            if (group === 0) {
                activeX = survivors;
                coefX = fitColumns(A, dxdt, survivors);
            } else {
                activeY = survivors;
                coefY = fitColumns(A, dydt, survivors);
            }
            yield {
                stepNumber: step,
                entities: makeBars(coefX, coefY, new Set(), threshold, false),
                edges: [],
                description: `Refit ${group === 0 ? "dx/dt" : "dy/dt"} on ${survivors.length} surviving term(s): [${(group === 0 ? coefX : coefY).map((value) => value.toFixed(3)).join(", ")}].`,
                codeLineNumber: 5,
                layout: "array",
                meta: {
                    samples: n,
                    iteration,
                    target: group,
                    threshold,
                    coefficients: [coefX, coefY],
                },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(coefX, coefY, new Set(), threshold, true),
        edges: [],
        description: `Sparse model: dx/dt = ${coefX
            .map((value, index) =>
                Math.abs(value) >= threshold ? `${value.toFixed(3)} ${TERMS[index]}` : "",
            )
            .filter(Boolean)
            .join(" + ")}; dy/dt = ${coefY
            .map((value, index) =>
                Math.abs(value) >= threshold ? `${value.toFixed(3)} ${TERMS[index]}` : "",
            )
            .filter(Boolean)
            .join(" + ")}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: {
            samples: n,
            threshold,
            coefficients: [coefX, coefY],
            activeTerms: [activeX.map((term) => TERMS[term]), activeY.map((term) => TERMS[term])],
            recovered: { a: coefX[1], b: coefX[2], c: coefY[1], d: coefY[2] },
        },
    };
}

/** The SINDy module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A dynamical system is often governed by only a few terms even though many could matter. SINDy writes the derivative as a linear combination of a library of candidate functions, solves for all coefficients, and then keeps only the large ones. Refitting on the survivors removes the bias that small spurious terms introduce, so a handful of iterations usually reveal the true equation.",
        invariants: [
            "Every refit uses only the terms that survived the threshold.",
            "A coefficient that is discarded is set exactly to zero.",
            "The library columns are fixed by the data; only the active subset changes.",
        ],
        correctness:
            "If the true dynamics lie in the span of the library and the derivative estimates are accurate, the least-squares solution concentrates mass on the true terms. Thresholding removes terms whose contribution is below the noise level, and refitting on the survivors converges to the sparse solution. The final coefficients reproduce the observed derivatives on the data.",
        complexityRationale:
            "Each least-squares refit forms an m x m normal matrix from n rows, costing O(n * m^2), and there are at most two refits per target per iteration. The library matrix is the only large allocation, at O(n * m).",
        uses: [
            "Discovering governing equations from simulation or sensor data",
            "System identification and control of physical processes",
            "Interpretable surrogate models for complex dynamics",
        ],
        references: [
            "Brunton, Proctor, and Kutz, Discovering Governing Equations from Data by Sparse Identification of Nonlinear Dynamical Systems, 2016",
            "Kaiser, Kutz, and Brunton, Sparse Identification of Nonlinear Dynamics for Model Predictive Control, 2018",
        ],
        workedExample:
            "For the linear system dx/dt = -0.5 x + 2 y and dy/dt = -2 x - 0.5 y, the library contains 1, x, y, x^2, xy, and y^2. After thresholding at 0.1, only the x and y columns survive, and the refit returns approximately -0.5 and 2 for dx/dt and -2 and -0.5 for dy/dt.",
    },
    id: "sindy",
    name: "SINDy",
    category: "ml-ai",
    complexity: { time: "O(I * n * m^2)", space: "O(n * m)" },
    defaultInput: {
        system: { a: -0.5, b: 2, c: -2, d: -0.5 },
        dt: 0.05,
        steps: 80,
        x0: 1,
        y0: 0,
        threshold: 0.1,
        iterations: 4,
    },
    visualType: "array",
    run,
    pseudocode: [
        "collect snapshots x(t) and estimate derivatives xdot with finite differences",
        "build the library of candidate terms [1, x, y, x^2, x y, y^2]",
        "solve the least-squares problem for each state variable",
        "for a fixed number of iterations",
        "  discard coefficients with magnitude below the threshold",
        "  refit the least squares on the surviving terms",
        "report the sparse coefficient vectors",
    ],
};

export default module;
