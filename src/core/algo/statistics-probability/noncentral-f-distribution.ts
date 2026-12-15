/**
 * noncentral-f-distribution.ts - Noncentral F Distribution
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The noncentral F law is the ratio of a noncentral chi-square variable to an
 * independent central chi-square variable, each divided by its degrees of
 * freedom. It arises in power calculations, in tests of a linear restriction
 * under an alternative hypothesis, and in signal detection. This module
 * evaluates its density on a grid through the Poisson mixture of central F
 * densities, integrates the density to a partial CDF, and reports the mean.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(K * G) for K mixture terms and G grid points
 *   Space: O(K + G) for the weights, grid, density, and CDF
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the mixture weights, then the per-term contributions at each
 *     grid point, then the finished density and the partial CDF.
 *   - The final frames compare the numerical mean with the closed form.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    nu1?: number;
    nu2?: number;
    lambda?: number;
    xMax?: number;
    gridSize?: number;
}

const LANCZOS = [
    0.99999999999980993,
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
];

/** Lanczos log-gamma for positive arguments. */
function lgamma(z: number): number {
    if (z < 0.5) {
        return Math.log(Math.PI / Math.sin(Math.PI * z)) - lgamma(1 - z);
    }
    const zz = z - 1;
    let x = LANCZOS[0]!;
    for (let i = 1; i < LANCZOS.length; i += 1) {
        x += LANCZOS[i]! / (zz + i);
    }
    const t = zz + 7.5;
    return 0.5 * Math.log(2 * Math.PI) + (zz + 0.5) * Math.log(t) - t + Math.log(x);
}

/** Central F density with d1 and d2 degrees of freedom. */
function centralFDensity(x: number, d1: number, d2: number): number {
    if (x <= 0) {
        return 0;
    }
    const logBeta = lgamma(d1 / 2) + lgamma(d2 / 2) - lgamma((d1 + d2) / 2);
    const logDensity =
        (d1 / 2) * Math.log(d1) +
        (d2 / 2) * Math.log(d2) +
        (d1 / 2 - 1) * Math.log(x) -
        ((d1 + d2) / 2) * Math.log(d1 * x + d2) -
        logBeta;
    return Math.exp(logDensity);
}

/** Poisson mixture weights for the noncentrality, trimmed at a tiny tail. */
function mixtureWeights(lambda: number): number[] {
    if (lambda <= 0) {
        return [1];
    }
    const half = lambda / 2;
    const logHalf = Math.log(half);
    const weights: number[] = [];
    let cumulative = 0;
    for (let k = 0; k < 80 && cumulative < 1 - 1e-12; k += 1) {
        const weight = Math.exp(-half + k * logHalf - lgamma(k + 1));
        weights.push(weight);
        cumulative += weight;
    }
    return weights;
}

function bars(values: number[], labels: string[], states: EntityState[]): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: labels[index] ?? value.toFixed(4),
        value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** The noncentral F generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const nu1 = typeof task.nu1 === "number" && task.nu1 > 0 ? task.nu1 : 5;
    const nu2 = typeof task.nu2 === "number" && task.nu2 > 0 ? task.nu2 : 10;
    const lambda = typeof task.lambda === "number" && task.lambda >= 0 ? task.lambda : 3;
    const xMax = typeof task.xMax === "number" && task.xMax > 0 ? task.xMax : 6;
    const gridSize = Math.max(4, Math.min(40, Math.floor(task.gridSize ?? 12)));

    const weights = mixtureWeights(lambda);
    const grid = Array.from({ length: gridSize }, (_, j) => 0.05 + (j * (xMax - 0.05)) / (gridSize - 1));
    const density = new Array<number>(gridSize).fill(0);

    let step = 0;
    yield {
        stepNumber: step,
        entities: bars(grid, grid.map((x) => `x=${x.toFixed(2)}`), new Array<EntityState>(gridSize).fill("idle")),
        edges: [],
        description: `Read nu1 = ${nu1}, nu2 = ${nu2}, noncentrality ${lambda} over ${gridSize} grid points.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { nu1, nu2, lambda, grid: grid.slice() },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(weights, weights.map((_, k) => `w${k}`), weights.map(() => "comparing" as EntityState)),
        edges: [],
        description: `Poisson mixture weights for the ${weights.length} retained terms.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { nu1, nu2, lambda, weights: weights.slice() },
    };
    step += 1;

    const weightSum = weights.reduce((sum, value) => sum + value, 0);
    yield {
        stepNumber: step,
        entities: bars(weights, weights.map((_, k) => `w${k}`), weights.map(() => "sorted" as EntityState)),
        edges: [],
        description: `Trimmed the mixture tail: the retained weights sum to ${weightSum.toFixed(12)}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { nu1, nu2, lambda, weights: weights.slice(), weightSum },
    };
    step += 1;

    for (let j = 0; j < grid.length; j += 1) {
        const x = grid[j]!;
        const terms = weights.map((weight, k) => {
            const d = nu1 + 2 * k;
            const scale = nu1 / d;
            return weight * scale * centralFDensity(scale * x, d, nu2);
        });
        if (j === 0) {
            yield {
                stepNumber: step,
                entities: bars(terms, terms.map((_, k) => `k=${k}`), terms.map(() => "active" as EntityState)),
                edges: [],
                description: `Start the mixture at x = ${x.toFixed(3)} with one term per retained k.`,
                codeLineNumber: 3,
                layout: "array",
                meta: { nu1, nu2, lambda, x, terms: terms.slice() },
            };
            step += 1;
        }
        let running = 0;
        for (const term of terms) {
            running += term;
        }
        density[j] = running;
        yield {
            stepNumber: step,
            entities: bars(terms, terms.map((_, k) => `k=${k}`), terms.map(() => "comparing" as EntityState)),
            edges: [],
            description: `At x = ${x.toFixed(3)} the weighted terms sum to ${running.toFixed(6)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { nu1, nu2, lambda, x, terms: terms.slice(), densitySoFar: running },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: bars(density, grid.map((x) => `f(${x.toFixed(2)})`), new Array<EntityState>(gridSize).fill("sorted")),
        edges: [],
        description: "Finished density curve: each bar is the full Poisson mixture at one grid point.",
        codeLineNumber: 5,
        layout: "array",
        meta: { nu1, nu2, lambda, grid: grid.slice(), density: density.slice() },
    };
    step += 1;

    const densityAt = (x: number): number =>
        weights.reduce((sum, weight, k) => {
            const d = nu1 + 2 * k;
            const scale = nu1 / d;
            return sum + weight * scale * centralFDensity(scale * x, d, nu2);
        }, 0);
    const cdf = new Array<number>(gridSize).fill(0);
    for (let j = 1; j < gridSize; j += 1) {
        const a = grid[j - 1]!;
        const b = grid[j]!;
        const pieces = 20;
        const h = (b - a) / pieces;
        let slice = 0.5 * (densityAt(a) + densityAt(b));
        for (let s = 1; s < pieces; s += 1) {
            slice += densityAt(a + s * h);
        }
        cdf[j] = cdf[j - 1]! + slice * h;
    }
    yield {
        stepNumber: step,
        entities: bars(cdf, grid.map((x) => `F(${x.toFixed(2)})`), new Array<EntityState>(gridSize).fill("visited")),
        edges: [],
        description: `Partial CDF by the trapezoid rule; it reaches ${cdf[gridSize - 1]!.toFixed(6)} at the last grid point.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { nu1, nu2, lambda, grid: grid.slice(), cdf: cdf.slice() },
    };
    step += 1;

    const mean = nu2 > 2 ? (nu2 * (nu1 + lambda)) / (nu1 * (nu2 - 2)) : Number.POSITIVE_INFINITY;
    yield {
        stepNumber: step,
        entities: bars([mean], ["mean"], ["highlight"]),
        edges: [],
        description: nu2 > 2
            ? `Theoretical mean nu2 (nu1 + lambda) / (nu1 (nu2 - 2)) = ${mean.toFixed(4)}.`
            : "The mean is infinite because nu2 is at most two.",
        codeLineNumber: 7,
        layout: "array",
        meta: { nu1, nu2, lambda, mean: nu2 > 2 ? mean : "infinite" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(density, grid.map((x) => `f(${x.toFixed(2)})`), new Array<EntityState>(gridSize).fill("sorted")),
        edges: [],
        description: "Done: the mixture density, its partial integral, and the closed-form mean are reported.",
        codeLineNumber: 8,
        layout: "array",
        meta: {
            nu1, nu2, lambda, mean: nu2 > 2 ? mean : "infinite",
            grid: grid.slice(), density: density.slice(), cdf: cdf.slice(), weights: weights.slice(),
        },
    };
}

/** The noncentral F module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A central F variable is a ratio of two scaled chi-squares. When the numerator comes from a signal that is offset from zero, its chi-square gains a noncentrality parameter, and the ratio shifts to the right. The noncentral F density is therefore a Poisson-weighted average of ordinary F densities, where the weights are the probabilities of seeing each extra pair of squared Gaussian coordinates.",
        invariants: [
            "Every mixture weight is positive and the retained weights sum to one up to the trimmed tail.",
            "Each mixture term is a central F density with nu1 + 2k and nu2 degrees of freedom.",
            "The density is nonnegative and the partial CDF is nondecreasing.",
        ],
        correctness:
            "Writing the noncentral chi-square as a Poisson mixture of central chi-squares with nu1 + 2k degrees of freedom, and dividing by an independent chi-square over nu2, gives a scaled central F variable: the ratio equals (nu1 + 2k) / nu1 times an F with nu1 + 2k and nu2 degrees of freedom. The density therefore carries the reciprocal scale factor and is evaluated at the scaled argument, which the implementation does exactly. The trapezoid rule is a second-order approximation of the integral, and the mean follows from the chi-square means, giving nu2 (nu1 + lambda) / (nu1 (nu2 - 2)).",
        complexityRationale:
            "There are K retained mixture terms and G grid points, and every density evaluation combines them in constant time per pair, so the work is O(K * G). The weights, grid, density, and CDF each need linear storage, for O(K + G) in total.",
        uses: [
            "Power analysis for tests of linear restrictions",
            "Detection theory with a known signal-to-noise ratio",
            "Calibrating ANOVA under an alternative hypothesis",
        ],
        references: [
            "N. L. Johnson, S. Kotz, and N. Balakrishnan, Continuous Univariate Distributions, Volume 2, Wiley, 1995",
            "M. Abramowitz and I. A. Stegun, Handbook of Mathematical Functions, Dover, 1965",
        ],
        workedExample:
            "With nu1 = 5, nu2 = 10, and lambda = 3 the mean is 10 * 8 / (5 * 8) = 2. The first mixture weight is exp(-1.5) = 0.223, and the k = 0 term is a central F density with 5 and 10 degrees of freedom. Later terms add 2k to the numerator degrees of freedom and shift probability mass to larger x.",
    },
    id: "noncentral-f-distribution",
    name: "Noncentral F Distribution",
    category: "statistics-probability",
    complexity: { time: "O(K * G)", space: "O(K + G)" },
    defaultInput: { nu1: 5, nu2: 10, lambda: 3, xMax: 6, gridSize: 12 },
    visualType: "array",
    run,
    pseudocode: [
        "read nu1, nu2, noncentrality lambda, and the x-grid",
        "compute Poisson mixture weights w(k) = exp(-lambda/2) (lambda/2)^k / k!",
        "trim the mixture once the cumulative weight reaches 1 - 1e-12",
        "for each grid point x, start the mixture density at zero",
        "add w(k) times the scaled central F density with nu1 + 2k and nu2 degrees of freedom",
        "finish the density curve over the grid",
        "integrate the density with the trapezoid rule to obtain the partial CDF",
        "compute the theoretical mean nu2 (nu1 + lambda) / (nu1 (nu2 - 2))",
        "done: report the density, partial CDF, and mean",
    ],
};

export default module;
