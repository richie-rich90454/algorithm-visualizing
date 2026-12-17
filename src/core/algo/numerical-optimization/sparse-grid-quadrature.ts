/**
 * sparse-grid-quadrature.ts - Smolyak Sparse-Grid Quadrature
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A full tensor-product quadrature uses (2^L+1)^d points in d dimensions, which
 * explodes quickly. The Smolyak construction combines low-order tensor rules
 * with alternating signs so that only multi-indices near the target level are
 * used. For two dimensions and level L the multi-indices i satisfy
 * L <= i1 + i2 <= L + 1, and the coefficient is minus one to the power
 * (L + 1 - i1 - i2). This module uses nested trapezoid rules on [-1, 1] and
 * coalesces duplicate nodes so each point carries the sum of its weights.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(number of tensor nodes) across the selected multi-indices
 *   Space: O(number of unique sparse-grid nodes)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid is a table with columns i1, i2, |i|, sign, nodes, partial.
 *   - The term currently being added is yellow; finished terms are green.
 *   - The final frame reports the estimate and its error.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type FunctionName = "constant" | "bilinear" | "x2y2";

const FUNCTIONS: FunctionName[] = ["constant", "bilinear", "x2y2"];

function evaluate(name: FunctionName, x: number, y: number): number {
    switch (name) {
        case "constant":
            return 1;
        case "bilinear":
            return x * y;
        case "x2y2":
            return x * x * y * y;
    }
}

function exactIntegral(name: FunctionName): number {
    switch (name) {
        case "constant":
            return 4;
        case "bilinear":
            return 0;
        case "x2y2":
            return 4 / 9;
    }
}

/** Nested trapezoid rule on [-1, 1] with 1, 3, 5, 9, ... nodes. */
function trapezoid(level: number): { xs: number[]; ws: number[] } {
    if (level <= 1) return { xs: [0], ws: [2] };
    const count = 2 ** (level - 1) + 1;
    const h = 2 / (count - 1);
    const xs = Array.from({ length: count }, (_, i) => -1 + i * h);
    const ws = xs.map((_, i) => (i === 0 || i === count - 1 ? h / 2 : h));
    return { xs, ws };
}

function binomial(n: number, k: number): number {
    if (k < 0 || k > n) return 0;
    let result = 1;
    for (let i = 0; i < k; i += 1) result = (result * (n - i)) / (i + 1);
    return Math.round(result);
}

interface Term {
    i1: number;
    i2: number;
    sum: number;
    coefficient: number;
    nodes: number;
}

function buildTerms(level: number): { terms: Term[]; q: number } {
    const q = level + 1;
    const terms: Term[] = [];
    for (let i1 = 1; i1 <= q; i1 += 1) {
        for (let i2 = 1; i2 <= q; i2 += 1) {
            const sum = i1 + i2;
            if (sum < q - 1 || sum > q) continue;
            const sign = (q - sum) % 2 === 0 ? 1 : -1;
            const rule1 = trapezoid(i1);
            const rule2 = trapezoid(i2);
            terms.push({
                i1,
                i2,
                sum,
                coefficient: sign * binomial(1, q - sum),
                nodes: rule1.xs.length * rule2.xs.length,
            });
        }
    }
    return { terms, q };
}

function makeCells(
    terms: Term[],
    partials: Array<number | null>,
    active: number,
    finalState: boolean,
    nodeCount: number,
): VisualEntity[] {
    const headers = ["i1", "i2", "|i|", "sign", "nodes", "partial"];
    const entities: VisualEntity[] = headers.map((label, col) => ({
        id: `head-${col}`,
        type: "cell",
        label,
        value: label,
        state: "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: -1, col, role: "header" },
    }));
    terms.forEach((term, row) => {
        const partial = partials[row];
        const values: Array<string | number> = [
            term.i1,
            term.i2,
            term.sum,
            term.coefficient > 0 ? "+" : "-",
            term.nodes,
            partial === null || partial === undefined ? "-" : partial.toFixed(6),
        ];
        values.forEach((display, col) => {
            let state: EntityState = "idle";
            if (finalState) state = "sorted";
            else if (row === active) state = "comparing";
            else if (partial !== null && partial !== undefined) state = "sorted";
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: String(display),
                value: typeof display === "number" ? display : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row,
                    col,
                    i1: term.i1,
                    i2: term.i2,
                    coefficient: term.coefficient,
                    nodeCount,
                },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { level?: number; fn?: string } | null) ?? {};
    const level = Math.max(1, Math.min(5, Math.floor(task.level ?? 3)));
    const fn = FUNCTIONS.includes(task.fn as FunctionName) ? (task.fn as FunctionName) : "x2y2";
    const { terms, q } = buildTerms(level);
    const weights = new Map<string, number>();
    const partials: Array<number | null> = terms.map(() => null);
    const exact = exactIntegral(fn);
    let step = 0;

    const estimate = (): number => {
        let total = 0;
        for (const [key, weight] of weights) {
            const [x, y] = key.split(",").map(Number) as [number, number];
            total += weight * evaluate(fn, x, y);
        }
        return total;
    };
    const meta = (phase: string, active: number, value: number) => ({
        rows: terms.length + 1,
        cols: 6,
        level,
        q,
        fn,
        phase,
        active,
        nodeCount: weights.size,
        totalWeight: [...weights.values()].reduce((sum, weight) => sum + weight, 0),
        estimate: value,
        exact,
        error: Math.abs(value - exact),
    });

    yield {
        stepNumber: step++,
        entities: makeCells(terms, partials, -1, false, 0),
        edges: [],
        description: `Level ${level} in two dimensions: nested trapezoid rules with ${2 ** (level - 1) + 1} nodes at the finest level.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta("init", -1, 0),
    };
    yield {
        stepNumber: step++,
        entities: makeCells(terms, partials, -1, false, 0),
        edges: [],
        description: `Listing ${terms.length} multi-index term(s) with i1 + i2 between ${q - 1} and ${q}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta("enumerate", -1, 0),
    };

    let running = 0;
    for (let row = 0; row < terms.length; row += 1) {
        const term = terms[row] as Term;
        const rule1 = trapezoid(term.i1);
        const rule2 = trapezoid(term.i2);
        yield {
            stepNumber: step++,
            entities: makeCells(terms, partials, row, false, weights.size),
            edges: [],
            description: `Term (${term.i1}, ${term.i2}) builds a ${rule1.xs.length} by ${rule2.xs.length} tensor rule with ${term.nodes} node(s).`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta("tensor", row, running),
        };
        yield {
            stepNumber: step++,
            entities: makeCells(terms, partials, row, false, weights.size),
            edges: [],
            description: `Its Smolyak coefficient is ${term.coefficient > 0 ? "+1" : "-1"} because (q - |i|) is ${q - term.sum}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta("coefficient", row, running),
        };
        for (let a = 0; a < rule1.xs.length; a += 1) {
            for (let b = 0; b < rule2.xs.length; b += 1) {
                const key = `${rule1.xs[a]},${rule2.xs[b]}`;
                const weight = term.coefficient * (rule1.ws[a] ?? 0) * (rule2.ws[b] ?? 0);
                weights.set(key, (weights.get(key) ?? 0) + weight);
            }
        }
        running = estimate();
        partials[row] = running;
        yield {
            stepNumber: step++,
            entities: makeCells(terms, partials, row, false, weights.size),
            edges: [],
            description: `Adding the signed rule gives a running estimate of ${running.toFixed(6)} over ${weights.size} unique node(s).`,
            codeLineNumber: 4,
            layout: "grid",
            meta: meta("accumulate", row, running),
        };
    }

    const finalEstimate = estimate();
    const totalWeight = [...weights.values()].reduce((sum, weight) => sum + weight, 0);
    yield {
        stepNumber: step++,
        entities: makeCells(terms, partials, -1, false, weights.size),
        edges: [],
        description: `Coalescing duplicates leaves ${weights.size} unique node(s) whose weights sum to ${totalWeight.toFixed(6)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: meta("coalesce", -1, finalEstimate),
    };
    yield {
        stepNumber: step++,
        entities: makeCells(terms, partials, -1, true, weights.size),
        edges: [],
        description: `Done: sparse estimate ${finalEstimate.toFixed(8)} versus exact ${exact.toFixed(8)} (error ${Math.abs(finalEstimate - exact).toExponential(2)}).`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...meta("done", -1, finalEstimate), done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A tensor rule in two dimensions evaluates a whole grid of points, most of which add little accuracy. The Smolyak formula says that a clever signed sum of a few small tensor rules reproduces the leading behavior of the full grid. Each term is a product of one-dimensional rules, and the sign alternates so the overlapping contributions cancel except where they improve the polynomial exactness.",
        invariants: [
            "Every selected multi-index has i1 + i2 between q minus one and q.",
            "The sign of a term is positive when q minus the index sum is even.",
            "Merged nodes carry the algebraic sum of all tensor weights that landed on them.",
        ],
        correctness:
            "The one-dimensional trapezoid rule integrates constants exactly, and its weight vector sums to two on [-1,1]. For any term the tensor weights sum to four because the product of two sums of two is four. The coefficients of the Smolyak sum telescope over the selected index set, so the combined weights also sum to four, making the rule exact for the constant function. The alternating coefficients are exactly the finite-difference weights that turn a sum of tensor interpolants into the hierarchical (multilevel) interpolant, which is the standard proof that the combination reproduces the Smolyak operator.",
        complexityRationale:
            "Work is proportional to the total number of tensor nodes over the chosen multi-indices, which grows like (log N) to the dimension power for the sparse grid. Space is the number of distinct nodes after coalescing, which is much smaller than the full tensor grid.",
        uses: [
            "Integrating smooth functions in many dimensions",
            "Uncertainty quantification with high-dimensional parameter spaces",
            "Solving stochastic partial differential equations with few samples",
        ],
        references: [
            "Smolyak, Quadrature and Interpolation Formulas for Tensor Products, 1963",
            "Gerstner and Griebel, Numerical Integration Using Sparse Grids, 1998",
            "Bungartz and Griebel, Sparse Grids, Acta Numerica 2004",
        ],
        workedExample:
            "At level three the terms are (1,3), (2,2), and (3,1) with coefficient plus one and (1,2), (2,1) with coefficient minus one. The positive terms evaluate five-point rules and the negative terms remove the coarser overlap, so the final grid has far fewer points than the full 5 by 5 tensor grid while still integrating the constant exactly.",
    },
    id: "sparse-grid-quadrature",
    name: "Smolyak Sparse-Grid Quadrature",
    category: "numerical-optimization",
    complexity: { time: "O(tensor nodes)", space: "O(unique sparse nodes)" },
    defaultInput: { level: 3, fn: "x2y2" },
    visualType: "grid",
    run,
    pseudocode: [
        "choose the level, the dimension two, and a nested trapezoid rule per direction",
        "list multi-indices whose sum lies between q minus d plus one and q",
        "for each multi-index form the tensor product of one-dimensional nodes",
        "weight it by the Smolyak sign and binomial coefficient",
        "add the weighted rule into the running sparse combination",
        "coalesce duplicate nodes so each point carries the summed weight",
        "done: report the sparse estimate and its error against the exact integral",
    ],
};

export default module;
