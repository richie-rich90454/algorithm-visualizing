/**
 * expectation-propagation.ts - Moment-Matching Message Passing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Expectation propagation approximates a posterior by a product of simple
 * Gaussian sites, one per likelihood factor. Each factor is visited in turn:
 * its site is removed to form the cavity, the cavity is multiplied by the true
 * likelihood, and the resulting tilted distribution is renormalized. A Gaussian
 * is then matched to the tilted mean and variance, and the site is chosen so
 * that the posterior minus the site reproduces that Gaussian. Unlike exact
 * sum-product it can represent non-Gaussian factors, and unlike naive
 * mean-field it matches moments rather than minimizing a one-directional
 * divergence.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * factors * grid) for grid quadrature
 *   Space: O(grid) for the densities plus O(factors) for the sites
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Each node is one grid point plotted at (x, density), so the curve shows
 *     the current approximate posterior.
 *   - The node closest to the posterior mean is highlighted; meta exposes the
 *     cavity and tilted moments for every update.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface EpStatsInput {
    observations?: number[];
    scales?: number[];
    family?: "laplace" | "gaussian";
    iterations?: number;
    gridPoints?: number;
}

interface Moments {
    mean: number;
    variance: number;
}

/** Trapezoidal integral of y over x. */
function trapz(y: number[], x: number[]): number {
    let total = 0;
    for (let i = 0; i + 1 < y.length; i += 1) {
        total += 0.5 * ((y[i] ?? 0) + (y[i + 1] ?? 0)) * ((x[i + 1] ?? 0) - (x[i] ?? 0));
    }
    return total;
}

/** Normalize a nonnegative density sampled on the grid. */
function normalize(density: number[], x: number[]): number[] {
    const mass = trapz(density, x);
    return mass > 0 ? density.map((value) => value / mass) : density.map(() => 0);
}

/** Mean and variance of a normalized density on the grid. */
function moments(density: number[], x: number[]): Moments {
    const total = trapz(density, x);
    if (total <= 0) {
        return { mean: 0, variance: 1 };
    }
    const mean =
        trapz(
            density.map((value, index) => value * (x[index] ?? 0)),
            x,
        ) / total;
    const second =
        trapz(
            density.map((value, index) => value * (x[index] ?? 0) ** 2),
            x,
        ) / total;
    return { mean, variance: Math.max(1e-9, second - mean * mean) };
}

/** Gaussian density with the given moments, evaluated on the grid. */
function gaussianDensity(x: number[], mean: number, variance: number): number[] {
    return x.map((value) => Math.exp((-0.5 * (value - mean) ** 2) / variance));
}

/** Unnormalized likelihood factor for one observation. */
export function likelihood(
    x: number[],
    observation: number,
    scale: number,
    family: "laplace" | "gaussian",
): number[] {
    const width = Math.max(1e-6, scale);
    return x.map((value) =>
        family === "gaussian"
            ? Math.exp(-0.5 * ((value - observation) / width) ** 2)
            : Math.exp(-Math.abs(value - observation) / width),
    );
}

function makePoints(x: number[], density: number[], mean: number, final: boolean): VisualEntity[] {
    let nearest = 0;
    x.forEach((value, index) => {
        if (Math.abs(value - mean) < Math.abs((x[nearest] ?? 0) - mean)) {
            nearest = index;
        }
    });
    return x.map((value, index) => {
        const state: EntityState = final ? "sorted" : index === nearest ? "comparing" : "visited";
        return {
            id: `grid-${index}`,
            type: "node" as const,
            label: density[index]!.toFixed(4),
            value: density[index] ?? 0,
            state,
            x: value,
            y: density[index] ?? 0,
            width: 0,
            height: 0,
            metadata: { index, x: value, density: density[index] ?? 0 },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as EpStatsInput | null) ?? {};
    const observations =
        Array.isArray(task.observations) && task.observations.length > 0
            ? task.observations.slice()
            : [1.0, -0.8];
    const scales =
        Array.isArray(task.scales) && task.scales.length === observations.length
            ? task.scales.slice()
            : observations.map((_value, index) => (index === 0 ? 0.7 : 0.5));
    const family: "laplace" | "gaussian" = task.family === "gaussian" ? "gaussian" : "laplace";
    const iterations =
        typeof task.iterations === "number" ? Math.max(1, Math.floor(task.iterations)) : 8;
    const gridPoints =
        typeof task.gridPoints === "number" ? Math.max(41, Math.floor(task.gridPoints)) : 241;
    const x = Array.from(
        { length: gridPoints },
        (_value, index) => -6 + (12 * index) / (gridPoints - 1),
    );

    const priorPrecision = 1;
    const priorNaturalMean = 0;
    const sitePrecision = observations.map(() => 0);
    const siteNaturalMean = observations.map(() => 0);

    const posteriorDensity = (): number[] => {
        const precision = priorPrecision + sitePrecision.reduce((total, value) => total + value, 0);
        const naturalMean =
            priorNaturalMean + siteNaturalMean.reduce((total, value) => total + value, 0);
        const mean = naturalMean / precision;
        return normalize(gaussianDensity(x, mean, 1 / precision), x);
    };

    let step = 0;
    let density = normalize(gaussianDensity(x, 0, 1), x);
    yield {
        stepNumber: step,
        entities: makePoints(x, density, 0, false),
        edges: [],
        description: "Start from a standard normal prior over the unknown mean.",
        codeLineNumber: 0,
        layout: "point",
        meta: { mean: 0, variance: 1, factor: -1, sweep: 0, phase: "prior" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makePoints(x, density, 0, false),
        edges: [],
        description: `Initialize ${observations.length} Gaussian sites with zero precision and zero natural mean.`,
        codeLineNumber: 1,
        layout: "point",
        meta: {
            mean: 0,
            variance: 1,
            sites: sitePrecision.map((precision) => [precision, 0]),
            phase: "init",
        },
    };
    step += 1;

    for (let sweep = 1; sweep <= iterations; sweep += 1) {
        let maxChange = 0;
        for (let factor = 0; factor < observations.length; factor += 1) {
            const totalPrecision =
                priorPrecision + sitePrecision.reduce((total, value) => total + value, 0);
            const totalNaturalMean =
                priorNaturalMean + siteNaturalMean.reduce((total, value) => total + value, 0);
            const cavityPrecision = totalPrecision - (sitePrecision[factor] ?? 0);
            if (cavityPrecision <= 0) {
                continue;
            }
            const cavityNaturalMean = totalNaturalMean - (siteNaturalMean[factor] ?? 0);
            const cavityMean = cavityNaturalMean / cavityPrecision;
            const cavityVariance = 1 / cavityPrecision;
            const cavityDensity = normalize(gaussianDensity(x, cavityMean, cavityVariance), x);

            yield {
                stepNumber: step,
                entities: makePoints(x, cavityDensity, cavityMean, false),
                edges: [],
                description: `Sweep ${sweep}, factor ${factor}: remove its site to get cavity mean ${cavityMean.toFixed(4)} and variance ${cavityVariance.toFixed(4)}.`,
                codeLineNumber: 2,
                layout: "point",
                meta: {
                    sweep,
                    factor,
                    phase: "cavity",
                    cavityMean,
                    cavityVariance,
                    sites: sitePrecision.map((precision, index) => [
                        precision,
                        siteNaturalMean[index] ?? 0,
                    ]),
                },
            };
            step += 1;

            const factorDensity = likelihood(
                x,
                observations[factor] ?? 0,
                scales[factor] ?? 1,
                family,
            );
            const tilted = normalize(
                cavityDensity.map((value, index) => value * (factorDensity[index] ?? 0)),
                x,
            );
            const tiltedMoments = moments(tilted, x);
            yield {
                stepNumber: step,
                entities: makePoints(x, tilted, tiltedMoments.mean, false),
                edges: [],
                description: `Multiply by the true likelihood and renormalize: tilted mean ${tiltedMoments.mean.toFixed(4)}, variance ${tiltedMoments.variance.toFixed(4)}.`,
                codeLineNumber: 3,
                layout: "point",
                meta: { sweep, factor, phase: "tilted", ...tiltedMoments },
            };
            step += 1;

            const newPrecision = 1 / tiltedMoments.variance - cavityPrecision;
            const newNaturalMean = tiltedMoments.mean / tiltedMoments.variance - cavityNaturalMean;
            maxChange = Math.max(
                maxChange,
                Math.abs(newPrecision - (sitePrecision[factor] ?? 0)),
                Math.abs(newNaturalMean - (siteNaturalMean[factor] ?? 0)),
            );
            sitePrecision[factor] = newPrecision;
            siteNaturalMean[factor] = newNaturalMean;
            yield {
                stepNumber: step,
                entities: makePoints(
                    x,
                    posteriorDensity(),
                    (priorNaturalMean +
                        siteNaturalMean.reduce((total, value) => total + value, 0)) /
                        (priorPrecision + sitePrecision.reduce((total, value) => total + value, 0)),
                    false,
                ),
                edges: [],
                description: `Match moments: site ${factor} becomes precision ${newPrecision.toFixed(4)} and mean ${(newNaturalMean / (newPrecision || 1)).toFixed(4)}.`,
                codeLineNumber: 3,
                layout: "point",
                meta: {
                    sweep,
                    factor,
                    phase: "site",
                    sitePrecision: newPrecision,
                    siteMean: newNaturalMean / (newPrecision || 1),
                },
            };
            step += 1;

            density = posteriorDensity();
            const posteriorMoments = moments(density, x);
            yield {
                stepNumber: step,
                entities: makePoints(x, density, posteriorMoments.mean, false),
                edges: [],
                description: `Posterior after the update: mean ${posteriorMoments.mean.toFixed(4)}, variance ${posteriorMoments.variance.toFixed(4)}.`,
                codeLineNumber: 4,
                layout: "point",
                meta: { sweep, factor, phase: "posterior", ...posteriorMoments },
            };
            step += 1;
        }

        density = posteriorDensity();
        const posteriorMoments = moments(density, x);
        yield {
            stepNumber: step,
            entities: makePoints(x, density, posteriorMoments.mean, false),
            edges: [],
            description: `Sweep ${sweep} finished with a largest site change of ${maxChange.toFixed(6)}.`,
            codeLineNumber: 5,
            layout: "point",
            meta: { sweep, phase: "sweep", maxChange, ...posteriorMoments },
        };
        step += 1;
        if (maxChange < 1e-9) {
            break;
        }
    }

    density = posteriorDensity();
    const finalMoments = moments(density, x);
    yield {
        stepNumber: step,
        entities: makePoints(x, density, finalMoments.mean, true),
        edges: [],
        description: `Done: approximate posterior mean ${finalMoments.mean.toFixed(4)} and variance ${finalMoments.variance.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: {
            ...finalMoments,
            sitePrecisions: sitePrecision.slice(),
            siteMeans: siteNaturalMean.map((value, index) => value / (sitePrecision[index] || 1)),
            converged: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "EP is a negotiation between the true factors and a set of simple stand-ins. To update one stand-in, remove it, look at what the rest of the model believes, multiply by the real factor, and then find the Gaussian that best matches the result. Put that Gaussian back and repeat. Each factor gets a turn, and the posterior settles once the stand-ins stop moving.",
        invariants: [
            "The posterior precision is the prior precision plus the sum of all site precisions.",
            "The cavity is exactly the posterior with the current site divided out.",
            "Each updated site reproduces the tilted mean and variance when combined with its cavity.",
        ],
        correctness:
            "For Gaussian factors and a Gaussian prior the tilted distribution is itself Gaussian, so one pass reproduces the exact posterior and later passes change nothing. For non-Gaussian factors EP is a fixed-point approximation: at convergence, dividing the posterior by a site and matching moments leaves that site unchanged. The moment-matched Gaussian is the unique Gaussian with the tilted mean and variance, so each update minimizes the reverse Kullback-Leibler divergence locally.",
        complexityRationale:
            "Every site update evaluates the cavity, the likelihood, and two trapezoidal moment integrals on a grid of G points, so a sweep over F factors costs O(F * G). At most iterations sweeps run, giving O(iterations * F * G) time and O(G + F) space.",
        uses: [
            "Approximate inference in Gaussian process classification",
            "Decoding in communication systems with non-Gaussian noise",
            "Sparse Bayesian regression with heavy-tailed priors",
        ],
        references: [
            "Minka, Expectation Propagation for Approximate Bayesian Inference, UAI 2001",
            "Opper and Winther, Gaussian Processes for Classification: Mean-Field Algorithms, Neural Computation 2000",
            "Bishop, Pattern Recognition and Machine Learning, Section 10.7",
        ],
        workedExample:
            "With a standard normal prior and one Laplace observation at 1.0 with scale 0.7, the cavity starts as the prior with mean 0 and variance 1. The tilted density is the prior times exp(-|x - 1| / 0.7), and its mean and variance define the first site. The posterior is then cavity times site, so it shifts toward the observation before the next sweep refines it.",
    },
    id: "expectation-propagation",
    name: "Expectation Propagation",
    category: "statistics-probability",
    complexity: { time: "O(iterations * factors * grid)", space: "O(grid + factors)" },
    defaultInput: {
        observations: [1.0, -0.8],
        scales: [0.7, 0.5],
        family: "laplace",
        iterations: 8,
        gridPoints: 241,
    },
    visualType: "point",
    run,
    pseudocode: [
        "place a normal prior over the unknown mean",
        "initialize one Gaussian site for each likelihood factor",
        "divide the current posterior by the site to form the cavity",
        "match the tilted distribution's mean and variance to update the site",
        "recompute the posterior from the prior and all sites",
        "repeat the sweeps until the moments stop changing",
        "done: report the approximate posterior mean and variance",
    ],
};

export default module;
