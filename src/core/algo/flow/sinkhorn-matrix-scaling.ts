/**
 * sinkhorn-matrix-scaling.ts - Sinkhorn-Knopp Matrix Scaling
 *
 * Entropic optimal transport asks for a nonnegative plan P with prescribed row
 * sums r and column sums c that minimizes <C, P> plus epsilon times the entropy
 * of P. The KKT conditions say P has the form diag(u) K diag(v) with
 * K = exp(-C / epsilon). Sinkhorn alternates the two exact marginal fixes:
 * scale rows to r, then columns to c, and repeat until both match.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeCells(
    plan: number[][],
    u: number[],
    v: number[],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const n = plan.length;
    const cells: VisualEntity[] = [];
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            const value = plan[i]?.[j] ?? 0;
            cells.push({
                id: `plan-${i}-${j}`,
                type: "cell" as const,
                label: value.toFixed(3),
                value,
                state: states.get(`${i},${j}`) ?? (value > 0 ? "visited" : "idle"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col: j, kind: "plan" },
            });
        }
    }
    for (let i = 0; i < n; i += 1) {
        cells.push({
            id: `u-${i}`,
            type: "cell" as const,
            label: `u=${(u[i] ?? 0).toFixed(3)}`,
            value: u[i] ?? 0,
            state: "highlight",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: n, col: i, kind: "u" },
        });
        cells.push({
            id: `v-${i}`,
            type: "cell" as const,
            label: `v=${(v[i] ?? 0).toFixed(3)}`,
            value: v[i] ?? 0,
            state: "active",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: n + 1, col: i, kind: "v" },
        });
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            cost?: number[][];
            row?: number[];
            col?: number[];
            epsilon?: number;
            maxIterations?: number;
        } | null) ?? {};
    const cost = task.cost ?? [
        [1, 2, 0],
        [0, 1, 2],
        [2, 0, 1],
    ];
    const n = cost.length;
    const row = task.row ?? [0.5, 0.3, 0.2];
    const col = task.col ?? [0.2, 0.4, 0.4];
    const epsilon = task.epsilon ?? 0.2;
    const maxIterations = task.maxIterations ?? 100;
    const tolerance = 1e-6;

    const kernel = cost.map((line) => line.map((c) => Math.exp(-c / epsilon)));
    const u = new Array<number>(n).fill(1);
    const v = new Array<number>(n).fill(1);
    const plan = (): number[][] =>
        kernel.map((line, i) => line.map((k, j) => (u[i] ?? 0) * k * (v[j] ?? 0)));

    let step = 0;
    let iteration = 0;
    let error = Infinity;

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<string, EntityState> = new Map(),
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const p = plan();
        return {
            stepNumber: step,
            entities: makeCells(p, u, v, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                iteration,
                error: Number.isFinite(error) ? error : 0,
                transportCost: p.reduce(
                    (sum, line, i) => sum + line.reduce((s, value, j) => s + value * (cost[i]?.[j] ?? 0), 0),
                    0,
                ),
                ...meta,
            },
        };
    };

    yield frame(`Sinkhorn with epsilon ${epsilon}: build K = exp(-C / epsilon).`, 0);
    step += 1;
    yield frame("Column scalings v start at one.", 1);
    step += 1;

    for (; iteration < maxIterations; iteration += 1) {
        for (let i = 0; i < n; i += 1) {
            const denominator = kernel[i]?.reduce((sum, k, j) => sum + k * (v[j] ?? 0), 0) ?? 0;
            u[i] = denominator > 0 ? (row[i] ?? 0) / denominator : 0;
        }
        yield frame(
            `Update the row scalings u so every row of P sums to its target.`,
            2,
            new Map(Array.from({ length: n }, (_, i) => [`${i},0`, "comparing"] as [string, EntityState])),
        );
        step += 1;

        for (let j = 0; j < n; j += 1) {
            const denominator = kernel.reduce((sum, line, i) => sum + (line[j] ?? 0) * (u[i] ?? 0), 0);
            v[j] = denominator > 0 ? (col[j] ?? 0) / denominator : 0;
        }
        yield frame(
            "Update the column scalings v so every column of P sums to its target.",
            3,
            new Map(Array.from({ length: n }, (_, j) => [`0,${j}`, "active"] as [string, EntityState])),
        );
        step += 1;

        const p = plan();
        const rowError = p.map((line, i) => Math.abs(line.reduce((s, x) => s + x, 0) - (row[i] ?? 0)));
        const colError = Array.from({ length: n }, (_, j) =>
            Math.abs(p.reduce((s, line) => s + (line[j] ?? 0), 0) - (col[j] ?? 0)),
        );
        error = Math.max(...rowError, ...colError);
        yield frame(
            `Marginal error is ${error.toExponential(2)} – ${error < tolerance ? "within tolerance" : "keep iterating"}.`,
            4,
            new Map(),
            { converged: error < tolerance },
        );
        step += 1;

        if (error < tolerance) {
            break;
        }
    }

    yield frame(
        `Stopped after ${iteration + 1} scaling round(s); the plan is diag(u) K diag(v).`,
        5,
        new Map(),
        { converged: error < tolerance },
    );
    step += 1;

    const p = plan();
    yield frame("Form the final transport plan P.", 6, new Map(), { plan: p.flat().map((x) => x.toFixed(4)).join(" ") });
    step += 1;

    const total = p.reduce(
        (sum, line, i) => sum + line.reduce((s, value, j) => s + value * (cost[i]?.[j] ?? 0), 0),
        0,
    );
    yield frame(
        `Done: transport cost ${total.toFixed(4)} after ${iteration + 1} round(s).`,
        7,
        new Map(),
        { transportCost: total, plan: p.flat().map((x) => x.toFixed(4)).join(" ") },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Entropic optimal transport smooths the classic transport problem with a penalty on how spread out the plan is. That penalty forces the optimal plan to factor as a row scaling times a fixed kernel times a column scaling. Sinkhorn simply alternates the two scalings: fix the columns while matching rows, then fix the rows while matching columns. Each step is exact, and the alternation converges to the unique factored plan.",
        invariants: [
            "Every iterate has the form P = diag(u) K diag(v) with positive scalings.",
            "After a row update every row sum equals its target exactly.",
            "After a column update every column sum equals its target exactly, while row sums are as close as the scalings allow.",
        ],
        correctness:
            "The entropically regularized problem is strictly convex on the transport polytope, so it has a unique minimizer. Its KKT conditions are exactly P = diag(u) K diag(v) together with the row and column sums. Sinkhorn is block coordinate descent on the dual, whose coordinate updates are the two closed-form scalings. The dual is convex, so alternating exact minimizations converge to the global optimum, and the marginal error goes to zero.",
        complexityRationale:
            "One round multiplies the n by n kernel by the scaling vectors twice, costing O(n^2). With R rounds the total is O(R n^2). The kernel, plan, and scaling vectors use O(n^2) space. Convergence is linear in practice, with a rate governed by epsilon and the cost spread.",
        uses: [
            "Optimal transport and distribution alignment in machine learning",
            "Matching and registration of point clouds and images",
            "Balancing matrices in iterative proportional fitting and contingency tables",
        ],
        references: [
            "R. Sinkhorn and P. Knopp, 'Concerning Nonnegative Matrices and Doubly Stochastic Matrices', Pacific Journal of Mathematics, 1967",
            "M. Cuturi, 'Sinkhorn Distances: Lightspeed Computation of Optimal Transport', NeurIPS 2013",
        ],
        workedExample:
            "For a 2x2 cost [[0,1],[1,0]], row sums [0.5,0.5], column sums [0.5,0.5], and epsilon 0.2, the kernel is [[1,0.0067],[0.0067,1]]. Scaling starts at one, rows are normalized to one half, then columns, and after a few rounds the plan is almost [[0.5,0],[0,0.5]] with transport cost near zero, matching the exact optimal transport plan.",
    },
    id: "sinkhorn-matrix-scaling",
    name: "Sinkhorn Matrix Scaling",
    category: "flow",
    complexity: { time: "O(R n^2)", space: "O(n^2)" },
    defaultInput: {
        cost: [
            [1, 2, 0],
            [0, 1, 2],
            [2, 0, 1],
        ],
        row: [0.5, 0.3, 0.2],
        col: [0.2, 0.4, 0.4],
        epsilon: 0.2,
        maxIterations: 100,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "build the Gibbs kernel K = exp(-cost / epsilon)",
        "initialize the column scalings v to one",
        "update row scalings u = row / (K v)",
        "update column scalings v = col / (Kᵀ u)",
        "measure the row and column marginal error",
        "repeat until the error is below tolerance",
        "form the transport plan P = diag(u) K diag(v)",
        "done: report the plan, its marginals, and its cost",
    ],
};

export default module;
