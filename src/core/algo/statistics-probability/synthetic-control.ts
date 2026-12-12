/**
 * synthetic-control.ts - Synthetic Control Method
 *
 * Synthetic control estimates the effect of an intervention on a single unit.
 * It builds a weighted average of untreated donor units whose pre-treatment
 * trajectory matches the treated unit as closely as possible. The weights are
 * constrained to the simplex, found by projected gradient descent. Comparing
 * the treated series with its synthetic twin after the intervention gives the
 * estimated effect.
 *
 * Time:  O(iterations * prePeriods * donors^2)
 * Space: O(periods * donors)
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface SyntheticInput {
    treated?: number[];
    donors?: number[][];
    treatmentTime?: number;
    iterations?: number;
}

/** Euclidean projection of a vector onto the probability simplex. */
export function projectSimplex(values: number[]): number[] {
    const sorted = [...values].sort((a, b) => b - a);
    let cumulative = 0;
    let theta = 0;
    for (let i = 0; i < sorted.length; i += 1) {
        cumulative += sorted[i] ?? 0;
        const candidate = (cumulative - 1) / (i + 1);
        if ((sorted[i] ?? 0) - candidate > 0) theta = candidate;
    }
    return values.map((value) => Math.max(0, value - theta));
}

/** Largest eigenvalue of a symmetric matrix by deterministic power iteration. */
function largestEigenvalue(matrix: number[][]): number {
    const n = matrix.length;
    if (n === 0) return 1;
    let vector = new Array<number>(n).fill(1 / Math.sqrt(n));
    let lambda = 1;
    for (let iteration = 0; iteration < 100; iteration += 1) {
        const next = matrix.map((row) => row.reduce((sum, value, j) => sum + value * (vector[j] ?? 0), 0));
        const norm = Math.sqrt(next.reduce((sum, value) => sum + value * value, 0));
        if (norm < 1e-12) break;
        vector = next.map((value) => value / norm);
        lambda = vector.reduce((sum, value, i) => sum + value * vector.reduce((inner, vj, j) => inner + (matrix[i]?.[j] ?? 0) * vj, 0), 0);
    }
    return Math.max(1e-9, lambda);
}

function makeCells(rows: number[][], treatedTime: number, activeColumn: number, done: boolean): VisualEntity[] {
    const entities: VisualEntity[] = [];
    rows.forEach((row, r) => {
        row.forEach((value, c) => {
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: value.toFixed(3),
                value,
                state: done ? "sorted" : c === activeColumn ? "comparing" : r < treatedTime ? "visited" : "idle",
                x: c,
                y: r,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, pre: r < treatedTime },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SyntheticInput | null) ?? {};
    const donors: number[][] = Array.isArray(task.donors) && task.donors.length >= 2
        ? task.donors.map((series) => (Array.isArray(series) ? series.map(Number) : [Number(series)]))
        : [
              [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
              [0, 1, 0, 1, 0, 1, 0, 1, 0, 1],
              [1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
              [0.5, 0.5, 1, 1, 1.5, 1.5, 1.5, 1.5, 2, 2],
          ];
    const periods = Math.min(...donors.map((series) => series.length));
    const treated: number[] = Array.isArray(task.treated) && task.treated.length >= periods
        ? task.treated.slice(0, periods).map(Number)
        : donors[0]!.map((_, t) =>
              t < 6
                  ? 0.1 * (donors[0]?.[t] ?? 0) + 0.2 * (donors[1]?.[t] ?? 0) + 0.3 * (donors[2]?.[t] ?? 0) + 0.4 * (donors[3]?.[t] ?? 0)
                  : 0.1 * (donors[0]?.[t] ?? 0) + 0.2 * (donors[1]?.[t] ?? 0) + 0.3 * (donors[2]?.[t] ?? 0) + 0.4 * (donors[3]?.[t] ?? 0) + 0.8,
          );
    const treatmentTime = Math.min(periods - 1, Math.max(1, Math.floor(Number(task.treatmentTime ?? 6)) || 6));
    const iterations = Math.min(200, Math.max(5, Math.floor(Number(task.iterations ?? 80)) || 80));
    const m = donors.length;

    const pre = treatmentTime;
    const x: number[][] = Array.from({ length: pre }, (_, t) => donors.map((series) => series[t] ?? 0));
    const y: number[] = treated.slice(0, pre);

    let weights = new Array<number>(m).fill(1 / m);
    const synthetic = (w: number[]): number[] => Array.from({ length: periods }, (_, t) => donors.reduce((sum, series, j) => sum + (series[t] ?? 0) * (w[j] ?? 0), 0));
    const rmse = (w: number[]): number => {
        const fit = synthetic(w);
        return Math.sqrt(y.reduce((sum, value, t) => sum + (value - (fit[t] ?? 0)) ** 2, 0) / Math.max(1, y.length));
    };
    const postGap = (w: number[]): number => {
        const fit = synthetic(w);
        let total = 0;
        let count = 0;
        for (let t = treatmentTime; t < periods; t += 1) {
            total += (treated[t] ?? 0) - (fit[t] ?? 0);
            count += 1;
        }
        return count > 0 ? total / count : 0;
    };

    const gram: number[][] = Array.from({ length: m }, () => new Array<number>(m).fill(0));
    for (let i = 0; i < m; i += 1) {
        for (let j = 0; j < m; j += 1) {
            let sum = 0;
            for (let t = 0; t < pre; t += 1) sum += (x[t]?.[i] ?? 0) * (x[t]?.[j] ?? 0);
            gram[i]![j] = sum / Math.max(1, pre);
        }
    }
    const stepSize = 1 / largestEigenvalue(gram);

    let step = 0;
    const table = (w: number[]): number[][] => {
        const fit = synthetic(w);
        return Array.from({ length: periods }, (_, t) => [treated[t] ?? 0, fit[t] ?? 0, (treated[t] ?? 0) - (fit[t] ?? 0)]);
    };

    yield {
        stepNumber: step,
        entities: makeCells(table(weights), treatmentTime, -1, false),
        edges: [],
        description: `Split ${periods} period(s) at time ${treatmentTime}: ${pre} pre-treatment and ${periods - treatmentTime} post-treatment.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { periods, treatmentTime, donors: m, treated: [...treated] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(table(weights), treatmentTime, -1, false),
        edges: [],
        description: `Stacked the pre-period donor matrix X (${pre} by ${m}) and the treated vector y.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { pre, donors: m, x: x.map((row) => [...row]), y: [...y] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(table(weights), treatmentTime, -1, false),
        edges: [],
        description: `Initialized the donor weights uniformly at ${weights.map((value) => value.toFixed(3)).join(", ")}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { weights: [...weights], preRmse: rmse(weights) },
    };
    step += 1;

    let previous = rmse(weights);
    let iteration = 0;
    for (; iteration < iterations; iteration += 1) {
        const fit = synthetic(weights);
        const residual = y.map((value, t) => (fit[t] ?? 0) - value);
        yield {
            stepNumber: step,
            entities: makeCells(table(weights), treatmentTime, 2, false),
            edges: [],
            description: `Iteration ${iteration + 1}: pre-period residual ${residual.map((value) => value.toFixed(3)).join(", ")}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { iteration: iteration + 1, residual, preRmse: rmse(weights) },
        };
        step += 1;

        const gradient = new Array<number>(m).fill(0);
        for (let j = 0; j < m; j += 1) {
            for (let t = 0; t < pre; t += 1) gradient[j] = (gradient[j] ?? 0) + (x[t]?.[j] ?? 0) * (residual[t] ?? 0);
        }
        const raw = weights.map((value, j) => value - stepSize * (gradient[j] ?? 0));
        yield {
            stepNumber: step,
            entities: makeCells(table(raw), treatmentTime, 2, false),
            edges: [],
            description: `Gradient step with size ${stepSize.toFixed(4)} moves the weights to ${raw.map((value) => value.toFixed(3)).join(", ")}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { iteration: iteration + 1, gradient, stepSize, raw: [...raw] },
        };
        step += 1;

        weights = projectSimplex(raw);
        const current = rmse(weights);
        yield {
            stepNumber: step,
            entities: makeCells(table(weights), treatmentTime, -1, false),
            edges: [],
            description: `Projected back onto the simplex: ${weights.map((value) => value.toFixed(3)).join(", ")} with pre RMSE ${current.toFixed(5)}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { iteration: iteration + 1, weights: [...weights], preRmse: current },
        };
        step += 1;

        if (previous - current < 1e-9) {
            iteration += 1;
            break;
        }
        previous = current;
    }

    const finalRmse = rmse(weights);
    yield {
        stepNumber: step,
        entities: makeCells(table(weights), treatmentTime, -1, false),
        edges: [],
        description: `Stopped after ${iteration} iteration(s): the pre-period RMSE no longer improves at ${finalRmse.toFixed(5)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { iterations: iteration, preRmse: finalRmse },
    };
    step += 1;

    const fit = synthetic(weights);
    yield {
        stepNumber: step,
        entities: makeCells(table(weights), treatmentTime, 1, false),
        edges: [],
        description: `Built the synthetic series from the donor outcomes and the final weights.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { synthetic: [...fit], weights: [...weights], postGap: postGap(weights) },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(table(weights), treatmentTime, -1, true),
        edges: [],
        description: `Done: donor weights ${weights.map((value) => value.toFixed(3)).join(", ")} and post-treatment gap ${postGap(weights).toFixed(3)}.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: {
            weights: [...weights],
            preRmse: finalRmse,
            postGap: postGap(weights),
            synthetic: [...fit],
            treated: [...treated],
            donors: donors.map((series) => [...series]),
            treatmentTime,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "When a policy hits one city and not another, the other cities are the comparison group. Synthetic control does not pick a single look-alike city; it blends all donors into one weighted comparison unit that tracked the treated unit before the intervention. If the blend matches the past closely, the divergence after the intervention is a credible estimate of the effect.",
        invariants: [
            "The donor weights are nonnegative and sum to one.",
            "The pre-treatment fit only improves or stays the same after each accepted projected gradient step.",
            "The synthetic series is a convex combination of donor series at every period.",
        ],
        correctness:
            "The objective is a convex quadratic in the weights, and the simplex is a convex set, so projected gradient descent with a step below one over the largest curvature converges to the constrained minimum. The projection is the exact Euclidean projection by the standard sorting characterization. Any feasible weight vector has at least the fitted residual of the returned one, so the synthetic unit is the best convex match to the pre-period treated path, and the post-period difference is then read off directly.",
        complexityRationale:
            "Each iteration forms the synthetic series in O(periods times donors), the residual in O(pre), and the gradient in O(pre times donors). The Gram matrix and its largest eigenvalue cost O(pre times donors squared) once. Total time is O(iterations times pre times donors squared), and storing the series and weights is O(periods times donors).",
        uses: [
            "Evaluating policy interventions with one treated region",
            "Estimating advertising or marketing lift for a single market",
            "Comparative case studies in economics and public health",
        ],
        references: [
            "Abadie and Gardeazabal, The Economic Costs of Conflict: A Case Study of the Basque Country, 2003",
            "Abadie, Diamond, and Hainmueller, Synthetic Control Methods for Comparative Case Studies, 2010",
            "Duchi, Shalev-Shwartz, Singer, and Chandra, Efficient Projections onto the l1-Ball, 2008",
        ],
        workedExample:
            "Four donor series are combined with weights 0.1, 0.2, 0.3 and 0.4 and the treated series follows the same combination before time six. Projected gradient descent recovers nearly those weights, so the pre-period RMSE falls close to zero. After time six the treated series jumps by 0.8 while the synthetic series keeps following the donors, so the post-treatment gap is about 0.8.",
    },
    id: "synthetic-control",
    name: "Synthetic Control",
    category: "statistics-probability",
    complexity: { time: "O(iterations * pre * donors^2)", space: "O(periods * donors)" },
    defaultInput: {
        treatmentTime: 6,
        iterations: 80,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "split the treated series into pre-treatment and post-treatment periods",
        "stack the donor series into a matrix X and the treated pre-period outcomes into y",
        "initialize the donor weights uniformly on the simplex",
        "compute the pre-period residual r = X w - y",
        "take a gradient step w = w - step * X transposed r",
        "project w back onto the simplex of nonnegative weights summing to one",
        "stop when the pre-period root mean squared error stops improving",
        "build the synthetic series as the donor outcomes times the final weights",
        "done: report the donor weights and the post-treatment gap",
    ],
};

export default module;
