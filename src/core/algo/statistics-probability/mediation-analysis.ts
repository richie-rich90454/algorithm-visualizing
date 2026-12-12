/**
 * mediation-analysis.ts - Decomposing a Total Effect
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Mediation analysis asks how much of the effect of a treatment X on an outcome
 * Y travels through an intermediate variable M. Three regressions answer it:
 * M on X gives the path a, Y on M and X gives the path b and the direct effect
 * c prime, and Y on X alone gives the total effect c. The indirect effect is the
 * product a times b, and for ordinary least squares with an intercept the
 * decomposition c = c prime + a times b holds exactly. The proportion mediated
 * is the indirect effect divided by the total.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n observations with a constant number of variables
 *   Space: O(n) for the three input vectors
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Three nodes X, M, and Y form a path diagram; each edge carries the
 *     coefficient that was estimated on the current frame.
 *   - Meta exposes every coefficient, the indirect effect, and the mediated
 *     proportion.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface MediationInput {
    x?: number[];
    m?: number[];
    y?: number[];
}

/** Solve a small dense linear system by Gaussian elimination. */
function solveLinear(matrix: number[][], vector: number[]): number[] {
    const n = vector.length;
    const a = matrix.map((row, i) => [...row, vector[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        const swap = a[col]!;
        a[col] = a[pivot]!;
        a[pivot] = swap;
        const divisor = a[col]?.[col] ?? 1;
        if (Math.abs(divisor) < 1e-12) {
            continue;
        }
        for (let row = 0; row < n; row += 1) {
            if (row !== col) {
                const factor = (a[row]?.[col] ?? 0) / divisor;
                for (let k = col; k <= n; k += 1) {
                    a[row]![k] = (a[row]?.[k] ?? 0) - factor * (a[col]?.[k] ?? 0);
                }
            }
        }
    }
    return Array.from({ length: n }, (_value, i) => (a[i]?.[n] ?? 0) / (a[i]?.[i] ?? 1));
}

/** OLS with an intercept; columns are predictor vectors. Returns [intercept, slopes...]. */
export function regress(y: number[], columns: number[][]): number[] {
    const k = columns.length + 1;
    const xtx = Array.from({ length: k }, () => new Array<number>(k).fill(0));
    const xty = new Array<number>(k).fill(0);
    y.forEach((target, row) => {
        const design = [1, ...columns.map((column) => column[row] ?? 0)];
        for (let i = 0; i < k; i += 1) {
            xty[i] = (xty[i] ?? 0) + (design[i] ?? 0) * target;
            for (let j = 0; j < k; j += 1) {
                xtx[i]![j] = (xtx[i]?.[j] ?? 0) + (design[i] ?? 0) * (design[j] ?? 0);
            }
        }
    });
    return solveLinear(xtx, xty);
}

function makeNodes(active: string): VisualEntity[] {
    const definitions = [
        { id: "x", label: "X", x: 0, y: 0 },
        { id: "m", label: "M", x: 1, y: 1.5 },
        { id: "y", label: "Y", x: 2, y: 0 },
    ];
    return definitions.map((definition) => ({
        id: definition.id,
        type: "node" as const,
        label: definition.label,
        value: definition.label,
        state: (definition.id === active ? "active" : "visited") as EntityState,
        x: definition.x,
        y: definition.y,
        width: 0,
        height: 0,
        metadata: { role: definition.id },
    }));
}

function makeEdges(labels: { a: string; b: string; direct: string }, active: string): VisualEdge[] {
    const edge = (id: string, sourceId: string, targetId: string, label: string): VisualEdge => ({
        id,
        sourceId,
        targetId,
        label,
        state: id === active ? "path" : label === "?" ? "idle" : "visited",
        directed: true,
    });
    return [
        edge("edge-x-m", "x", "m", labels.a),
        edge("edge-m-y", "m", "y", labels.b),
        edge("edge-x-y", "x", "y", labels.direct),
    ];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MediationInput | null) ?? {};
    const x =
        Array.isArray(task.x) && task.x.length >= 4
            ? task.x.slice()
            : [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 2.5];
    const m =
        Array.isArray(task.m) && task.m.length === x.length
            ? task.m.slice()
            : x.map((value, index) => 0.8 * value + [0.1, -0.2, 0.05, -0.1, 0, 0.15, -0.05, 0.2, -0.15, 0.1][index]!);
    const y =
        Array.isArray(task.y) && task.y.length === x.length
            ? task.y.slice()
            : m.map((value, index) => 0.5 * value + 0.4 * (x[index] ?? 0) + [0.05, -0.1, 0.02, 0.08, -0.05, 0.1, -0.02, 0.05, -0.08, 0.03][index]!);

    const labels = { a: "?", b: "?", direct: "?" };
    let step = 0;
    yield {
        stepNumber: step,
        entities: makeNodes("x"),
        edges: makeEdges(labels, ""),
        description: `Read ${x.length} observations of treatment X, mediator M, and outcome Y.`,
        codeLineNumber: 0,
        layout: "graph",
        meta: { x: x.slice(), m: m.slice(), y: y.slice() },
    };
    step += 1;

    const a = regress(m, [x])[1] ?? 0;
    labels.a = a.toFixed(3);
    yield {
        stepNumber: step,
        entities: makeNodes("m"),
        edges: makeEdges(labels, "edge-x-m"),
        description: `Regress M on X: the path coefficient is a = ${a.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "graph",
        meta: { a },
    };
    step += 1;

    const joint = regress(y, [m, x]);
    const b = joint[1] ?? 0;
    const cPrime = joint[2] ?? 0;
    labels.b = b.toFixed(3);
    labels.direct = cPrime.toFixed(3);
    yield {
        stepNumber: step,
        entities: makeNodes("y"),
        edges: makeEdges(labels, "edge-m-y"),
        description: `Regress Y on M and X: b = ${b.toFixed(4)} and the direct effect c prime = ${cPrime.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "graph",
        meta: { b, cPrime },
    };
    step += 1;

    const c = regress(y, [x])[1] ?? 0;
    yield {
        stepNumber: step,
        entities: makeNodes("x"),
        edges: makeEdges({ ...labels, direct: c.toFixed(3) }, "edge-x-y"),
        description: `Regress Y on X alone: the total effect is c = ${c.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "graph",
        meta: { c },
    };
    step += 1;

    const indirect = a * b;
    yield {
        stepNumber: step,
        entities: makeNodes("m"),
        edges: makeEdges(labels, "edge-x-m"),
        description: `Multiply the paths: the indirect effect is a times b = ${indirect.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "graph",
        meta: { a, b, indirect },
    };
    step += 1;

    const residual = c - (cPrime + indirect);
    yield {
        stepNumber: step,
        entities: makeNodes("y"),
        edges: makeEdges(labels, "edge-x-y"),
        description: `Check the decomposition: c prime plus a times b = ${(cPrime + indirect).toFixed(4)} versus c = ${c.toFixed(4)}, residual ${residual.toExponential(2)}.`,
        codeLineNumber: 5,
        layout: "graph",
        meta: { c, cPrime, indirect, residual },
    };
    step += 1;

    const proportion = Math.abs(c) > 1e-12 ? indirect / c : 0;
    yield {
        stepNumber: step,
        entities: makeNodes("m"),
        edges: makeEdges(labels, "edge-x-m"),
        description: `The mediated proportion is ${(proportion * 100).toFixed(2)} percent of the total effect.`,
        codeLineNumber: 6,
        layout: "graph",
        meta: { indirect, total: c, proportion },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeNodes(""),
        edges: makeEdges(labels, ""),
        description: `Record the path diagram: X to M ${labels.a}, M to Y ${labels.b}, X to Y ${labels.direct}.`,
        codeLineNumber: 7,
        layout: "graph",
        meta: { a, b, c, cPrime, indirect, proportion },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeNodes(""),
        edges: makeEdges(labels, ""),
        description: `Done: total ${c.toFixed(4)} = direct ${cPrime.toFixed(4)} plus indirect ${indirect.toFixed(4)}.`,
        codeLineNumber: 8,
        layout: "graph",
        meta: { a, b, c, cPrime, indirect, proportion, converged: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If a treatment changes an intermediate variable and that intermediate variable changes the outcome, part of the treatment's effect is carried along the chain. Measuring the chain requires three regressions: one for each link and one for the whole path. The product of the two links estimates the carried part, and whatever is left over is the direct part. With linear models and an intercept the pieces add up exactly, which makes the accounting easy to check.",
        invariants: [
            "The total effect equals the direct effect plus the product of the two path coefficients.",
            "The mediator regression uses the same observations as the outcome regressions.",
            "The mediated proportion is the indirect effect divided by the total effect whenever the total is not zero.",
        ],
        correctness:
            "For OLS with an intercept, the fitted values obey the Frisch-Waugh-Lovell decomposition: the coefficient of X in the joint regression on M and X is the part of the X effect orthogonal to M, while the coefficient of M captures the path through M. Multiplying the X-to-M slope by the M-to-Y slope gives exactly the difference between the total and direct slopes, so c = c prime + a b is an algebraic identity, not an approximation. This is why the residual in the demonstration is at the level of floating-point roundoff.",
        complexityRationale:
            "Each regression builds a design matrix with a constant number of columns and solves a constant-size normal equation, so every pass over the n observations is O(n) time. The three vectors need O(n) space.",
        uses: [
            "Explaining how a drug affects an outcome through a biomarker",
            "Marketing attribution across intermediate engagement metrics",
            "Social science studies that separate direct and transmitted effects",
        ],
        references: [
            "Baron and Kenny, The Moderator-Mediator Variable Distinction in Social Psychological Research, JPSP 1986",
            "MacKinnon, Fairchild, and Fritz, Mediation Analysis, Annual Review of Psychology 2007",
            "Imai, Keele, and Tingley, A General Approach to Causal Mediation Analysis, Psychological Methods 2010",
        ],
        workedExample:
            "With a slope of 0.8 from X to M, a slope of 0.5 from M to Y, and a direct slope of 0.4, the indirect effect is 0.4 and the total effect is 0.8. If the total regression had reported 0.8, the decomposition 0.4 + 0.4 would match exactly; a mediated proportion of 0.4 over 0.8 is fifty percent.",
    },
    id: "mediation-analysis",
    name: "Mediation Analysis",
    category: "statistics-probability",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        x: [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 2.5],
        m: [-1.5, -1.4, -0.75, -0.5, 0, 0.55, 0.75, 1.4, 1.45, 2.1],
        y: [-0.75, -0.85, -0.42, -0.22, -0.05, 0.38, 0.35, 0.85, 0.73, 1.18],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read the treatment X, mediator M, and outcome Y",
        "regress M on X to get the path coefficient a",
        "regress Y on M and X to get b and the direct effect c prime",
        "regress Y on X alone to get the total effect c",
        "multiply a by b to obtain the indirect effect",
        "check that the indirect effect plus c prime equals c",
        "compute the proportion of the effect that is mediated",
        "record the path diagram with every coefficient",
        "done: report the effects",
    ],
};

export default module;
