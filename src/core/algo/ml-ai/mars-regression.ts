/**
 * mars-regression.ts - Multivariate Adaptive Regression Splines
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * MARS builds a flexible regression by adding hinge basis functions of the
 * form max(0, x - knot) and max(0, knot - x). Starting from the intercept, it
 * scans every candidate knot and direction, fits the enlarged model by least
 * squares, and keeps the hinge that reduces the residual sum of squares the
 * most. Because the hinges bend the fit at chosen knots, the model captures
 * nonlinearity while staying a sum of simple linear pieces.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * knots * n * p^2)
 *   Space: O(n * p)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per basis function shows its fitted coefficient.
 *   - The newest hinge is yellow; earlier terms are visited.
 *   - meta carries the knots, coefficients, and residual sum of squares.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Basis =
    | { kind: "intercept" }
    | { kind: "hinge"; knot: number; direction: 1 | -1 };

interface MarsInput {
    x: number[];
    y: number[];
    maxTerms: number;
}

function evaluate(basis: Basis, x: number): number {
    if (basis.kind === "intercept") return 1;
    return basis.direction === 1 ? Math.max(0, x - basis.knot) : Math.max(0, basis.knot - x);
}

function termName(basis: Basis): string {
    if (basis.kind === "intercept") return "1";
    return basis.direction === 1 ? `h+(${basis.knot})` : `h-(${basis.knot})`;
}

function designMatrix(bases: Basis[], x: number[]): number[][] {
    return x.map((value) => bases.map((basis) => evaluate(basis, value)));
}

function solveLinearSystem(a: number[][], b: number[]): number[] {
    const n = b.length;
    const m = a.map((row, i) => [...row, b[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let r = col + 1; r < n; r += 1) {
            if (Math.abs(m[r]?.[col] ?? 0) > Math.abs(m[pivot]?.[col] ?? 0)) pivot = r;
        }
        const swap = m[col] as number[];
        m[col] = m[pivot] as number[];
        m[pivot] = swap;
        const pv = m[col]?.[col] ?? 0;
        if (Math.abs(pv) < 1e-12) continue;
        for (let r = 0; r < n; r += 1) {
            if (r === col) continue;
            const factor = (m[r]?.[col] ?? 0) / pv;
            for (let c = col; c <= n; c += 1) {
                m[r]![c] = (m[r]?.[c] ?? 0) - factor * (m[col]?.[c] ?? 0);
            }
        }
    }
    return m.map((row, i) => {
        const diagonal = row[i] ?? 0;
        return Math.abs(diagonal) < 1e-12 ? 0 : (row[n] ?? 0) / diagonal;
    });
}

function leastSquares(design: number[][], y: number[]): { coefficients: number[]; sse: number } {
    const p = design[0]?.length ?? 0;
    const gram = Array.from({ length: p }, (_, i) =>
        Array.from({ length: p }, (_, j) => {
            let sum = i === j ? 1e-9 : 0;
            for (const row of design) sum += (row[i] ?? 0) * (row[j] ?? 0);
            return sum;
        }),
    );
    const rhs = Array.from({ length: p }, (_, i) =>
        design.reduce((sum, row, r) => sum + (row[i] ?? 0) * (y[r] ?? 0), 0),
    );
    const coefficients = solveLinearSystem(gram, rhs);
    let sse = 0;
    for (let r = 0; r < design.length; r += 1) {
        const predicted = design[r]!.reduce((sum, value, i) => sum + value * (coefficients[i] ?? 0), 0);
        sse += (predicted - (y[r] ?? 0)) ** 2;
    }
    return { coefficients, sse };
}

function makeEntities(bases: Basis[], coefficients: number[], newest: number): VisualEntity[] {
    return bases.map((basis, index) => {
        const state: EntityState = index === newest ? "pivot" : "visited";
        const coefficient = coefficients[index] ?? 0;
        return {
            id: `basis-${index}`,
            type: "bar" as const,
            label: `${termName(basis)}: ${coefficient.toFixed(3)}`,
            value: coefficient,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, coefficient },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Partial<MarsInput> | null) ?? {};
    const x = Array.isArray(task.x) && task.x.length >= 4
        ? task.x.map((value) => Number(value)).filter((value) => Number.isFinite(value))
        : [1, 2, 3, 4, 5, 6, 7, 8];
    const y = Array.isArray(task.y) && task.y.length === x.length
        ? task.y.map((value) => Number(value))
        : [1, 1.5, 2.2, 2.6, 5.1, 5.6, 6.4, 6.9];
    const maxTerms = Math.min(6, Math.max(1, Math.floor(Number(task.maxTerms) || 3)));

    const unique = [...new Set(x)].sort((a, b) => a - b);
    const knots: number[] = [];
    for (let i = 0; i + 1 < unique.length; i += 1) {
        knots.push(((unique[i] ?? 0) + (unique[i + 1] ?? 0)) / 2);
    }

    const bases: Basis[] = [{ kind: "intercept" }];
    let fitted = leastSquares(designMatrix(bases, x), y);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeEntities(bases, fitted.coefficients, 0),
        edges: [],
        description: `Start from the intercept; residual sum of squares ${fitted.sse.toFixed(4)}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { terms: [termName(bases[0] as Basis)], sse: fitted.sse },
    };
    step += 1;

    for (let term = 0; term < maxTerms; term += 1) {
        yield {
            stepNumber: step,
            entities: makeEntities(bases, fitted.coefficients, bases.length - 1),
            edges: [],
            description: `Forward step ${term + 1}: look for the hinge that lowers the residual sum of squares the most.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { step: term, sse: fitted.sse },
        };
        step += 1;

        let bestKnot = knots[0] ?? 0;
        let bestDirection: 1 | -1 = 1;
        let bestSse = fitted.sse;
        let bestBasis: Basis = { kind: "hinge", knot: bestKnot, direction: 1 };
        for (const knot of knots) {
            for (const direction of [1, -1] as const) {
                const candidate: Basis = { kind: "hinge", knot, direction };
                const trial = leastSquares(designMatrix([...bases, candidate], x), y);
                if (trial.sse < bestSse - 1e-12) {
                    bestSse = trial.sse;
                    bestKnot = knot;
                    bestDirection = direction;
                    bestBasis = candidate;
                }
            }
        }

        yield {
            stepNumber: step,
            entities: makeEntities([...bases, bestBasis], fitted.coefficients, bases.length),
            edges: [],
            description: `Best candidate ${termName(bestBasis)} lowers the sum of squares from ${fitted.sse.toFixed(4)} to ${bestSse.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { knot: bestKnot, direction: bestDirection, trialSse: bestSse },
        };
        step += 1;

        const improvement = fitted.sse - bestSse;
        yield {
            stepNumber: step,
            entities: makeEntities(bases, fitted.coefficients, bases.length - 1),
            edges: [],
            description: improvement <= 1e-9
                ? `Improvement ${improvement.toFixed(6)} is within tolerance, so the forward pass stops with ${bases.length} terms.`
                : `Improvement ${improvement.toFixed(4)} clears the tolerance, so ${termName(bestBasis)} is accepted.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { improvement, accepted: improvement > 1e-9, sse: fitted.sse },
        };
        step += 1;
        if (improvement <= 1e-9) {
            break;
        }

        bases.push(bestBasis);
        fitted = leastSquares(designMatrix(bases, x), y);

        yield {
            stepNumber: step,
            entities: makeEntities(bases, fitted.coefficients, bases.length - 1),
            edges: [],
            description: `Added ${termName(bestBasis)} and refit; residual sum of squares ${fitted.sse.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { terms: bases.map(termName), sse: fitted.sse },
        };
        step += 1;
    }

    const design = designMatrix(bases, x);
    const predictions = design.map((row) =>
        row.reduce((sum, value, i) => sum + value * (fitted.coefficients[i] ?? 0), 0),
    );

    yield {
        stepNumber: step,
        entities: makeEntities(bases, fitted.coefficients, -1),
        edges: [],
        description: `Done: ${bases.length} basis functions with residual sum of squares ${fitted.sse.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            terms: bases.map(termName),
            knots: bases.flatMap((basis) => (basis.kind === "hinge" ? [basis.knot] : [])),
            coefficients: [...fitted.coefficients],
            sse: fitted.sse,
            predictions,
            x: [...x],
            y: [...y],
        },
    };
}

const module: AlgorithmModule = {
    id: "mars-regression",
    name: "MARS Regression",
    category: "ml-ai",
    complexity: { time: "O(steps * knots * n * p^2)", space: "O(n * p)" },
    defaultInput: {
        x: [1, 2, 3, 4, 5, 6, 7, 8],
        y: [1, 1.5, 2.2, 2.6, 5.1, 5.6, 6.4, 6.9],
        maxTerms: 3,
    },
    visualType: "array",
    run,
    pseudocode: [
        "start with the intercept basis and fit it by least squares",
        "for each forward step until the term budget is reached",
        "scan every candidate knot and hinge direction; fit and score each trial basis",
        "keep the hinge that lowers the residual sum of squares the most, or stop if none does",
        "add the chosen hinge and refit all coefficients by least squares",
        "done: report the selected knots, coefficients, and fitted values",
    ],
    education: {
        intuition:
            "A line cannot bend, but a sum of hinge functions can. Each hinge is flat on one side of a knot and linear on the other, so adding one changes the slope only beyond that knot. Greedily adding the hinge that explains the most remaining error produces a piecewise linear fit, and least squares keeps every coefficient jointly optimal after each addition.",
        invariants: [
            "The residual sum of squares never increases when a hinge is added.",
            "Every basis function is either the constant one or a hinge with a single knot.",
            "The coefficients always minimize the squared error for the current basis set.",
        ],
        correctness:
            "At each step the candidate set is finite, and the algorithm evaluates every candidate by an exact least squares fit, so the chosen hinge is the one with the smallest residual sum of squares among all single additions. Because the fit is recomputed after each addition, the final coefficients are the least squares solution for the selected basis expansion. The procedure is greedy and therefore not guaranteed to find the global best subset, but it monotonically improves the training criterion.",
        complexityRationale:
            "There are O(knots) candidates and two directions at each step. Scoring one candidate builds an n by p design and solves a p by p system, which is O(n * p^2), and there are at most steps times knots candidates, giving the stated time. The design matrix and coefficient vectors use O(n * p) space.",
        uses: [
            "Interpretable nonlinear regression in tabular data",
            "Feature construction with automatic knot selection",
            "Baseline models where a piecewise linear response is expected",
        ],
        references: [
            "Friedman, Multivariate Adaptive Regression Splines, Annals of Statistics, 1991",
            "Hastie, Tibshirani, and Friedman, The Elements of Statistical Learning, Chapter 9",
        ],
        workedExample:
            "For the points (1, 1) through (8, 6.9) the response jumps between x = 4 and x = 5. The first chosen hinge is max(0, x - 4.5), which lets the fit rise sharply after the jump, and a second hinge on the other side smooths the low region. The final prediction is the intercept plus the coefficient-weighted hinges.",
    },
};

export default module;
