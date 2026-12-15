/**
 * gumbel-copula.ts - Gumbel Archimedean Copula
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A copula is a joint distribution for uniform margins that separates
 * dependence from the marginal distributions. The Gumbel family is an
 * Archimedean copula with generator (-ln t)^theta. It is asymmetric and has
 * upper tail dependence, which makes it a natural model for joint extremes
 * such as two assets crashing together. This module evaluates the copula on a
 * grid and reports two quantities that follow from theta: Kendall's tau and
 * the upper tail dependence coefficient.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(grid^2)
 *   Space: O(grid^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Each cell is one (u, v) pair of the grid, filled row by row.
 *   - The current row is comparing; finished rows are sorted; future rows are
 *     idle and show a question mark.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface GumbelInput {
    theta?: number;
    grid?: number;
}

function copulaAt(u: number, v: number, theta: number): number {
    const a = -Math.log(u);
    const b = -Math.log(v);
    const root = Math.pow(Math.pow(a, theta) + Math.pow(b, theta), 1 / theta);
    return Math.exp(-root);
}

function makeCells(
    us: number[],
    values: number[][],
    row: number,
    state: (r: number, c: number) => EntityState,
    show: (r: number, c: number) => string,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let r = 0; r < us.length; r += 1) {
        for (let c = 0; c < us.length; c += 1) {
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label: show(r, c),
                value: values[r]?.[c] ?? 0,
                state: state(r, c),
                x: c,
                y: r,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, u: us[c] ?? 0, v: us[r] ?? 0 },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GumbelInput | null) ?? {};
    const theta = Math.max(1, Number(task.theta ?? 1.5) || 1.5);
    const grid = Math.max(3, Math.min(8, Math.floor(Number(task.grid ?? 5)) || 5));
    const us = Array.from({ length: grid }, (_, i) => (i + 1) / (grid + 1));
    const values: number[][] = Array.from({ length: grid }, () => new Array<number>(grid).fill(0));
    const tau = 1 - 1 / theta;
    const tail = 2 - Math.pow(2, 1 / theta);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(us, values, -1, (r) => (r === 0 ? "comparing" : "idle"), () => "?"),
        edges: [],
        description: `Set theta = ${theta.toFixed(2)} and a ${grid} by ${grid} grid of uniform points from ${us[0]?.toFixed(2)} to ${us[us.length - 1]?.toFixed(2)}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: grid, cols: grid, theta, tau, tailDependence: tail },
    };
    step += 1;

    for (let r = 0; r < grid; r += 1) {
        const v = us[r] ?? 0;
        const logV = -Math.log(v);
        const logs = us.map((u) => -Math.log(u));
        for (let c = 0; c < grid; c += 1) values[r]![c] = logs[c] ?? 0;
        yield {
            stepNumber: step,
            entities: makeCells(us, values, r, (rr) => (rr < r ? "sorted" : rr === r ? "comparing" : "idle"), (rr, c) =>
                rr <= r ? (values[rr]?.[c] ?? 0).toFixed(3) : "?",
            ),
            edges: [],
            description: `Row ${r}: take minus the natural log of u (${logs.map((x) => x.toFixed(2)).join(", ")}) and of v = ${logV.toFixed(2)}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { rows: grid, cols: grid, row: r, theta, logs, logV, tau, tailDependence: tail },
        };
        step += 1;

        const sums = logs.map((a) => Math.pow(a, theta) + Math.pow(logV, theta));
        const roots = sums.map((s) => Math.pow(s, 1 / theta));
        for (let c = 0; c < grid; c += 1) values[r]![c] = roots[c] ?? 0;
        yield {
            stepNumber: step,
            entities: makeCells(us, values, r, (rr) => (rr < r ? "sorted" : rr === r ? "comparing" : "idle"), (rr, c) =>
                rr <= r ? (values[rr]?.[c] ?? 0).toFixed(3) : "?",
            ),
            edges: [],
            description: `Raise each log to theta, add the pairs, and take the theta-th root; the smallest root is ${Math.min(...roots).toFixed(3)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { rows: grid, cols: grid, row: r, theta, sums, roots, tau, tailDependence: tail },
        };
        step += 1;

        const copula = roots.map((x) => Math.exp(-x));
        for (let c = 0; c < grid; c += 1) values[r]![c] = copula[c] ?? 0;
        yield {
            stepNumber: step,
            entities: makeCells(us, values, r, (rr) => (rr < r ? "sorted" : rr === r ? "comparing" : "idle"), (rr, c) =>
                rr <= r ? (values[rr]?.[c] ?? 0).toFixed(3) : "?",
            ),
            edges: [],
            description: `Exponentiate the negative roots to get C(u, v) for row ${r}; the row maximum is ${Math.max(...copula).toFixed(3)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { rows: grid, cols: grid, row: r, theta, copula, tau, tailDependence: tail },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(us, values, r, (rr) => (rr <= r ? "sorted" : "idle"), (rr, c) =>
                rr <= r ? (values[rr]?.[c] ?? 0).toFixed(3) : "?",
            ),
            edges: [],
            description: `Record row ${r}; ${r + 1} of ${grid} rows are now in the grid.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { rows: grid, cols: grid, row: r, theta, tau, tailDependence: tail },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(us, values, grid, () => "sorted", (r, c) => (values[r]?.[c] ?? 0).toFixed(3)),
        edges: [],
        description: `Done: theta = ${theta.toFixed(2)} gives Kendall's tau ${tau.toFixed(3)} and upper tail dependence ${tail.toFixed(3)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { rows: grid, cols: grid, theta, tau, tailDependence: tail, grid: values, us },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Marginal distributions tell you about one variable at a time, but not how two variables move together. A copula strips each variable down to its uniform rank and models only the joint ranks. The Gumbel copula concentrates dependence in the upper corner, so large values arrive together more often than small ones do, which matches the behavior of simultaneous losses in markets or of joint floods.",
        invariants: [
            "Every entry of the grid lies between zero and one.",
            "The copula is increasing in each argument and equals the independence product when theta is one.",
            "Kendall's tau equals one minus one over theta, and upper tail dependence equals two minus two to the one over theta.",
        ],
        correctness:
            "Archimedean copulas have the form C(u, v) = phi inverse of (phi(u) + phi(v)) for a convex decreasing generator phi with phi(1) = 0. For the Gumbel family phi(t) = (-ln t)^theta and its inverse is exp(-s^(1/theta)), which is exactly the expression evaluated in each cell. Because the generator is strict and completely monotone for theta at least one, the resulting function is a genuine copula. The tau and tail-dependence formulas are standard closed forms for this family.",
        complexityRationale:
            "Each of the grid squared cells needs two logarithms and a few powers, so time is O(grid^2). The grid of values is stored, giving O(grid^2) space.",
        uses: [
            "Modeling joint extremes in finance and insurance",
            "Dependence between rainfall and river levels",
            "Sensitivity analysis where inputs share a tail dependence",
        ],
        references: [
            "Nelsen, An Introduction to Copulas, Second Edition, Springer 2006",
            "Gumbel, Distributions des valeurs extremes en plusieurs dimensions, 1960",
            "Joe, Multivariate Models and Dependence Concepts, Chapman and Hall 1997",
        ],
        workedExample:
            "With theta = 1.5 at u = v = 0.5, each minus log is 0.693, each raised to 1.5 is 0.577, the sum is 1.155, and the 1.5-th root is 0.782. Exponentiating the negative gives C = 0.457, well above the independence value 0.25. The same theta gives tau = 0.333 and upper tail dependence 0.413.",
    },
    id: "gumbel-copula",
    name: "Gumbel Copula",
    category: "statistics-probability",
    complexity: { time: "O(grid^2)", space: "O(grid^2)" },
    defaultInput: { theta: 1.5, grid: 5 },
    visualType: "grid",
    run,
    pseudocode: [
        "set theta and the grid of uniform points",
        "for each row, take minus the log of u and v",
        "raise each to theta, add, and take the theta-th root",
        "exponentiate the negative sum to get the copula value",
        "record the row of the grid",
        "done: report tau and the upper tail dependence, which follow from theta",
    ],
};

export default module;
