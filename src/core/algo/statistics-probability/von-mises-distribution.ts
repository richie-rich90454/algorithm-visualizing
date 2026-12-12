/**
 * von-mises-distribution.ts - Von Mises Circular Distribution
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The von Mises distribution is the circular analogue of the normal
 * distribution. Angles cluster around a mean direction mu with a
 * concentration kappa, and the density is proportional to exp(kappa *
 * cos(theta - mu)) normalized by 2 pi times the modified Bessel function
 * I0(kappa). Given observed angles, the module estimates mu from the
 * resultant vector and solves the moment equation I1(kappa) / I0(kappa) =
 * R, the mean resultant length, by bisection.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + bins + iterations) for n angles and a fixed Bessel series
 *   Space: O(bins) for the density bars
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per angular bin shows the fitted density at the bin center.
 *   - Meta carries the resultant components, the mean direction, the mean
 *     resultant length, the fitted concentration, and the normalizer.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface VonMisesInput {
    angles?: number[];
    bins?: number;
    iterations?: number;
}

/** Modified Bessel function of the first kind, order zero, by power series. */
function besselI0(kappa: number): number {
    const half = kappa / 2;
    let term = 1;
    let sum = 1;
    for (let k = 1; k < 60; k += 1) {
        term *= (half * half) / (k * k);
        sum += term;
        if (term < 1e-16 * sum) {
            break;
        }
    }
    return sum;
}

/** Modified Bessel function of the first kind, order one, by power series. */
function besselI1(kappa: number): number {
    const half = kappa / 2;
    let term = half;
    let sum = half;
    for (let k = 1; k < 60; k += 1) {
        term *= (half * half) / (k * (k + 1));
        sum += term;
        if (Math.abs(term) < 1e-16 * Math.abs(sum)) {
            break;
        }
    }
    return sum;
}

/** Mean resultant length of a von Mises distribution, I1 / I0. */
function meanResultant(kappa: number): number {
    const i0 = besselI0(kappa);
    return i0 === 0 ? 0 : besselI1(kappa) / i0;
}

/** Density of the von Mises law at one angle. */
function density(theta: number, mu: number, kappa: number, i0: number): number {
    return Math.exp(kappa * Math.cos(theta - mu)) / (2 * Math.PI * i0);
}

/** Build the density bars for the current parameter values. */
function makeBins(
    binCount: number,
    mu: number,
    kappa: number,
    i0: number,
    active: number,
): VisualEntity[] {
    const width = (2 * Math.PI) / binCount;
    return Array.from({ length: binCount }, (_, index) => {
        const center = (index + 0.5) * width;
        const value = density(center, mu, kappa, i0);
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `${(center / Math.PI).toFixed(2)} pi: ${value.toFixed(3)}`,
            value,
            state: index === active ? ("highlight" as const) : ("idle" as const),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, center, kappa },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as VonMisesInput | null) ?? {};
    const angles = Array.isArray(task.angles)
        ? task.angles.filter((a): a is number => typeof a === "number" && Number.isFinite(a))
        : [0.2, 0.5, 0.7, 1.0, 1.2, 1.4, 1.8, 2.0, 2.2, 2.5];
    const data = angles.length > 0 ? angles : [0.2, 0.5, 0.7, 1.0, 1.2, 1.4, 1.8, 2.0, 2.2, 2.5];
    const binCount =
        typeof task.bins === "number" ? Math.max(4, Math.min(64, Math.floor(task.bins))) : 12;
    const iterations =
        typeof task.iterations === "number"
            ? Math.max(1, Math.min(60, Math.floor(task.iterations)))
            : 24;

    let cosineSum = 0;
    let sineSum = 0;
    for (const angle of data) {
        cosineSum += Math.cos(angle);
        sineSum += Math.sin(angle);
    }
    const c = cosineSum / data.length;
    const s = sineSum / data.length;
    const r = Math.min(1 - 1e-12, Math.max(0, Math.hypot(c, s)));
    const mu = Math.hypot(c, s) < 1e-12 ? 0 : Math.atan2(s, c);

    let step = 0;
    let kappa = 1;
    let i0 = besselI0(kappa);
    yield {
        stepNumber: step,
        entities: makeBins(binCount, mu, kappa, i0, -1),
        edges: [],
        description: `Resultant vector from ${data.length} angles: C=${c.toFixed(4)}, S=${s.toFixed(4)}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n: data.length, C: c, S: s, R: r, bins: binCount, angles: data.slice() },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBins(binCount, mu, kappa, i0, -1),
        edges: [],
        description: `Mean direction mu=${mu.toFixed(4)} radians from atan2(S, C).`,
        codeLineNumber: 1,
        layout: "array",
        meta: { n: data.length, mu, R: r, bins: binCount },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBins(binCount, mu, kappa, i0, -1),
        edges: [],
        description: `Mean resultant length R=${r.toFixed(4)} measures how tightly the angles cluster.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { n: data.length, mu, R: r, bins: binCount },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBins(binCount, mu, kappa, i0, -1),
        edges: [],
        description: `Normalizer 2 pi I0(${kappa.toFixed(2)})=${(2 * Math.PI * i0).toFixed(6)} from the Bessel series.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { n: data.length, mu, R: r, kappa, I0: i0, bins: binCount },
    };
    step += 1;

    let low = 1e-9;
    let high = 1000;
    for (let it = 0; it < iterations; it += 1) {
        const mid = (low + high) / 2;
        const a = meanResultant(mid);
        if (a < r) {
            low = mid;
        } else {
            high = mid;
        }
        kappa = (low + high) / 2;
        i0 = besselI0(kappa);
        yield {
            stepNumber: step,
            entities: makeBins(binCount, mu, kappa, i0, it % binCount),
            edges: [],
            description: `Bisection ${it + 1}: A(${mid.toFixed(4)})=${a.toFixed(6)} versus R=${r.toFixed(6)}, bracket [${low.toFixed(4)}, ${high.toFixed(4)}].`,
            codeLineNumber: 4,
            layout: "array",
            meta: {
                n: data.length,
                mu,
                R: r,
                kappa,
                I0: i0,
                iteration: it + 1,
                low,
                high,
                bins: binCount,
            },
        };
        step += 1;
    }

    kappa = (low + high) / 2;
    i0 = besselI0(kappa);
    yield {
        stepNumber: step,
        entities: makeBins(binCount, mu, kappa, i0, -1),
        edges: [],
        description: `Fitted density with kappa=${kappa.toFixed(4)} across ${binCount} bins.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { n: data.length, mu, R: r, kappa, I0: i0, bins: binCount },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBins(binCount, mu, kappa, i0, -1),
        edges: [],
        description: `Done: mean direction ${mu.toFixed(4)}, concentration ${kappa.toFixed(4)}, R ${r.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { n: data.length, mu, R: r, kappa, I0: i0, bins: binCount, iterations },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Angles live on a circle, so averaging them as plain numbers fails: the mean of zero and 359 degrees should be 179.5 or 0, not 179.5. Von Mises avoids that by treating each angle as a unit vector, adding the vectors, and reading the direction of the sum as the mean direction and its length as a measure of concentration. The density wraps a bell curve around the circle, and the concentration parameter plays the role of one over the variance.",
        invariants: [
            "The density is nonnegative and integrates to one over a full turn.",
            "The mean direction is unchanged when every angle is shifted by the same amount.",
            "The mean resultant length R lies between zero and one.",
        ],
        correctness:
            "Writing the angles as unit vectors gives a resultant with components C and S, so its direction is the angle that maximizes the sum of cosines and its length R is the maximized average. For a von Mises law the expected cosine of a random angle about its mean is exactly I1(kappa) / I0(kappa), so matching this function to R yields the maximum likelihood concentration. Because A(kappa) increases monotonically from zero to one, bisection converges to the unique solution whenever R is strictly between those limits.",
        complexityRationale:
            "One pass over the angles forms the resultant, and each bisection step evaluates a fixed number of Bessel series terms plus one density per bin. The iteration count is fixed, so the total work is linear in the data and bins, and the space is proportional to the number of bins.",
        uses: [
            "Modeling wind directions and animal heading in ecology",
            "Circular statistics for phase and orientation measurements",
            "Building blocks for von Mises-Fisher embeddings in machine learning",
        ],
        references: [
            "Mardia and Jupp, Directional Statistics, Wiley, 2000",
            "Fisher, Statistical Analysis of Circular Data, Cambridge University Press, 1993",
        ],
        workedExample:
            "With angles clustered near 1.2 radians, the resultant has C about 0.79 and S about 0.60, so R is about 0.99 and mu is about 0.65. Since R is close to one, the bisection pushes kappa far above one, and the fitted density becomes a narrow bump centered on the mean direction.",
    },
    id: "von-mises-distribution",
    name: "Von Mises Circular Distribution",
    category: "statistics-probability",
    complexity: { time: "O(n + bins)", space: "O(bins)" },
    defaultInput: {
        angles: [0.2, 0.5, 0.7, 1.0, 1.2, 1.4, 1.8, 2.0, 2.2, 2.5],
        bins: 12,
        iterations: 24,
    },
    visualType: "array",
    run,
    pseudocode: [
        "collect the angles and form the resultant vector",
        "set the mean direction from the resultant vector",
        "compute the mean resultant length R",
        "evaluate I0(kappa) from its power series",
        "solve A(kappa) = R for the concentration kappa",
        "evaluate the density at each angle bin",
        "done: report mean direction, concentration, and the density curve",
    ],
};

export default module;
