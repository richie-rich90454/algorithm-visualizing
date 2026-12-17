/**
 * rician-distribution.ts - Rice (Rician) Distribution PDF and CDF
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Rice distribution describes the magnitude of a two-dimensional
 * Gaussian vector whose components have equal variance and a nonzero mean.
 * It is the standard fading model in communications and also appears when
 * measuring the length of a noisy signal. Its density multiplies a Bessel
 * function I0 by a Gaussian envelope, and setting the noncentrality to zero
 * recovers the Rayleigh distribution. This module evaluates the density on a
 * grid, integrates it for the cumulative probability, and reports the
 * closed-form mean and variance.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m * (K + B)) for m grid points, K quadrature nodes, and B Bessel terms
 *   Space: O(m) for the displayed table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The table has columns x, density f(x), and cumulative F(x).
 *   - The row being evaluated is yellow; the final table is green.
 *   - meta carries nu, sigma, the moments, and the sampled table.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Modified Bessel function of the first kind, order zero, by its power series. */
export function besselI0(x: number): number {
    const ax = Math.abs(x);
    let sum = 1;
    let term = 1;
    for (let k = 1; k < 200; k += 1) {
        term *= (ax * ax) / (4 * k * k);
        sum += term;
        if (term < sum * 1e-16) {
            break;
        }
    }
    return sum;
}

/** Modified Bessel function of the first kind, order one, by its power series. */
export function besselI1(x: number): number {
    const ax = Math.abs(x);
    let sum = 0;
    let term = ax / 2;
    for (let k = 0; k < 200; k += 1) {
        if (k > 0) {
            term *= (ax * ax) / (4 * k * (k + 1));
        }
        sum += term;
        if (Math.abs(term) < Math.abs(sum) * 1e-16 + 1e-300) {
            break;
        }
    }
    return x < 0 ? -sum : sum;
}

/** Rice density at x for noncentrality nu and scale sigma. */
export function ricianPdf(x: number, nu: number, sigma: number): number {
    if (x < 0 || sigma <= 0) {
        return 0;
    }
    const s2 = sigma * sigma;
    return (x / s2) * Math.exp(-(x * x + nu * nu) / (2 * s2)) * besselI0((x * nu) / s2);
}

/** Rice cumulative probability by composite Simpson integration of the density. */
export function ricianCdf(x: number, nu: number, sigma: number, intervals = 400): number {
    if (x <= 0) {
        return 0;
    }
    const n = intervals % 2 === 0 ? intervals : intervals + 1;
    const h = x / n;
    let sum = ricianPdf(0, nu, sigma) + ricianPdf(x, nu, sigma);
    for (let i = 1; i < n; i += 1) {
        sum += (i % 2 === 1 ? 4 : 2) * ricianPdf(i * h, nu, sigma);
    }
    return Math.min(1, Math.max(0, (h / 3) * sum));
}

/** Mean of the Rice distribution. */
export function ricianMean(nu: number, sigma: number): number {
    const s2 = sigma * sigma;
    const t = (nu * nu) / (4 * s2);
    const u = (nu * nu) / (2 * s2);
    return (
        sigma * Math.sqrt(Math.PI / 2) * Math.exp(-t) * ((1 + u) * besselI0(t) + u * besselI1(t))
    );
}

/** Variance of the Rice distribution. */
export function ricianVariance(nu: number, sigma: number): number {
    const mean = ricianMean(nu, sigma);
    return 2 * sigma * sigma + nu * nu - mean * mean;
}

/** Build the density and distribution table cells. */
function makeCells(
    xs: number[],
    pdfs: number[],
    cdfs: number[],
    active: number,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < xs.length; i += 1) {
        const values = [xs[i] ?? 0, pdfs[i] ?? 0, cdfs[i] ?? 0];
        const labels = [
            (xs[i] ?? 0).toFixed(3),
            (pdfs[i] ?? 0).toFixed(5),
            (cdfs[i] ?? 0).toFixed(5),
        ];
        for (let col = 0; col < 3; col += 1) {
            entities.push({
                id: `cell-${i}-${col}`,
                type: "cell",
                label: labels[col] ?? "",
                value: values[col] ?? 0,
                state: done ? "sorted" : i === active ? "comparing" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col, x: xs[i] ?? 0, role: col },
            });
        }
    }
    return entities;
}

/** The Rice distribution generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { nu?: number; sigma?: number; points?: number } | null) ?? {};
    // shortcut: clamp the noncentrality so the Bessel series stays representable
    const nu = typeof task.nu === "number" && task.nu >= 0 ? Math.min(15, task.nu) : 1;
    const sigma = typeof task.sigma === "number" && task.sigma > 0 ? task.sigma : 1;
    const m = Math.min(50, Math.max(3, Math.floor(Number(task.points ?? 11)) || 11));
    const xmax = Math.max(1e-6, nu + 5 * sigma);
    const xs = Array.from({ length: m }, (_, i) => (i * xmax) / (m - 1));
    const pdfs = xs.map((x) => ricianPdf(x, nu, sigma));
    const cdfs = xs.map((x) => ricianCdf(x, nu, sigma));
    const mean = ricianMean(nu, sigma);
    const variance = ricianVariance(nu, sigma);

    const meta = (added: number, done: boolean) => ({
        rows: m,
        cols: 3,
        nu,
        sigma,
        mean,
        variance,
        added,
        xs: [...xs],
        pdfs: [...pdfs],
        cdfs: [...cdfs],
        done,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(xs, pdfs, cdfs, -1, false),
        edges: [],
        description: `Rice distribution with noncentrality ${nu} and scale ${sigma}: evaluate the density on ${m} points.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(0, false),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(xs, pdfs, cdfs, -1, false),
        edges: [],
        description: `Grid runs from x = 0 to x = ${xmax.toFixed(3)}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: meta(0, false),
    };
    step += 1;

    for (let i = 0; i < m; i += 1) {
        const x = xs[i] ?? 0;
        yield {
            stepNumber: step,
            entities: makeCells(xs, pdfs, cdfs, i, false),
            edges: [],
            description: `x = ${x.toFixed(3)}: I0(${((x * nu) / (sigma * sigma)).toFixed(3)}) = ${besselI0((x * nu) / (sigma * sigma)).toFixed(6)}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta(i, false),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(xs, pdfs, cdfs, i, false),
            edges: [],
            description: `Density f(${x.toFixed(3)}) = ${(pdfs[i] ?? 0).toFixed(6)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: meta(i, false),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(xs, pdfs, cdfs, i, false),
            edges: [],
            description: `Cumulative probability F(${x.toFixed(3)}) = ${(cdfs[i] ?? 0).toFixed(6)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: meta(i + 1, false),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(xs, pdfs, cdfs, -1, false),
        edges: [],
        description: `Closed forms: mean ${mean.toFixed(5)}, variance ${variance.toFixed(6)}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: meta(m, false),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(xs, pdfs, cdfs, -1, true),
        edges: [],
        description: `Done: the Rice(${nu}, ${sigma}) table is complete and the CDF approaches one.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: meta(m, true),
    };
}

/** The Rice distribution module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Picture a two-dimensional Gaussian cloud whose center sits away from the origin. The distance from the origin to a random point in that cloud is what the Rice distribution describes. When the center is at the origin the distance is Rayleigh, but moving the center off origin makes small distances less likely and shifts the mass outward. The Bessel factor accounts for the extra overlap between the Gaussian blob and the circle of radius x.",
        invariants: [
            "The density is nonnegative and integrates to one over the positive half-line.",
            "The cumulative probability is monotone, starting at zero and approaching one.",
            "When nu is zero the density and CDF reduce exactly to the Rayleigh formulas.",
            "The mean squared value equals 2 sigma squared plus nu squared.",
        ],
        correctness:
            "If X and Y are independent Gaussian with common variance sigma squared and means nu and zero, then transforming to polar coordinates gives radius R and the Rice density after integrating out the angle. The angular integral is exactly 2 pi times the modified Bessel function I0 of x nu over sigma squared, which produces the displayed formula. Integrating the density numerically yields the CDF, and the moment formulas follow from the same polar integral using the Bessel moment identities. The Rayleigh case is the special case nu = 0 where I0 vanishes from the exponent.",
        complexityRationale:
            "Each grid point needs one Bessel series with B terms and one Simpson integral with K density evaluations, so the total is O(m (K + B)). Only the three-column table is stored, which is O(m).",
        uses: [
            "Modeling signal magnitude in wireless fading channels",
            "MRI magnitude images where the underlying signal has a nonzero mean",
            "Radar and sonar envelope detection",
        ],
        references: [
            "Rice, Mathematical Analysis of Random Noise, Bell System Technical Journal, 1945",
            "Abramowitz and Stegun, Handbook of Mathematical Functions, Section 9.6, 1964",
            "Simon, Probability Distributions Involving Gaussian Random Variables, Springer, 2006",
        ],
        workedExample:
            "With nu = 1 and sigma = 1 the mean is about 1.55 and the variance about 0.65. At x = 0 the density is zero, it peaks near x = 1.6, and by x = 5 the cumulative probability is essentially one. Setting nu = 0 would instead give the Rayleigh mean sqrt(pi/2), about 1.253.",
    },
    id: "rician-distribution",
    name: "Rician Distribution",
    category: "statistics-probability",
    complexity: { time: "O(m * (K + B))", space: "O(m)" },
    defaultInput: { nu: 1, sigma: 1, points: 11 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the noncentrality nu and the scale sigma",
        "build the x grid from zero to a tail cutoff",
        "evaluate the modified Bessel function I0 at each grid point",
        "form the Rice density from the Bessel term",
        "integrate the density to obtain the CDF at each point",
        "report the closed-form mean and variance",
        "done: report the Rice distribution table",
    ],
};

export default module;
