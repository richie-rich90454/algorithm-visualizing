/**
 * kozachenko-leonenko-entropy.ts - Nearest-Neighbor Differential Entropy
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Kozachenko-Leonenko estimator measures the differential entropy of a
 * continuous distribution from samples alone. Around each sample it grows a
 * ball until it contains exactly k neighbors. The smaller that ball, the
 * denser the distribution there, so the average log radius estimates the
 * average log density and therefore the entropy. In two dimensions the
 * estimate is the digamma of N minus the digamma of k, plus the log of pi,
 * plus twice the average log radius.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N^2 log N) for the neighbor searches
 *   Space: O(N)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Each node is a sample in the plane.
 *   - The current sample is comparing and its k nearest neighbors are
 *     highlighted.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface EntropyInput {
    count?: number;
    k?: number;
    seed?: number;
}

function nextUniform(state: { s: number }): number {
    state.s = (Math.imul(1664525, state.s) + 1013904223) >>> 0;
    return (state.s + 0.5) / 4294967296;
}

/** Digamma at an integer by the harmonic sum, exact for positive integers. */
function digammaInteger(n: number): number {
    let sum = 0;
    for (let j = 1; j < n; j += 1) sum += 1 / j;
    return sum - 0.5772156649015329;
}

function gaussianPairs(count: number, rng: { s: number }): Array<{ x: number; y: number }> {
    const points: Array<{ x: number; y: number }> = [];
    while (points.length < count) {
        const u1 = Math.max(1e-12, nextUniform(rng));
        const u2 = nextUniform(rng);
        const radius = Math.sqrt(-2 * Math.log(u1));
        points.push({ x: radius * Math.cos(2 * Math.PI * u2), y: radius * Math.sin(2 * Math.PI * u2) });
    }
    return points.slice(0, count);
}

function makeEntities(
    points: Array<{ x: number; y: number }>,
    current: number,
    neighbors: Set<number>,
): VisualEntity[] {
    return points.map((point, index) => {
        const state: EntityState = index === current ? "comparing" : neighbors.has(index) ? "highlight" : "idle";
        return {
            id: `point-${index}`,
            type: "node",
            label: `${index}`,
            value: Math.hypot(point.x, point.y),
            state,
            x: point.x,
            y: point.y,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as EntropyInput | null) ?? {};
    const count = Math.max(4, Math.min(60, Math.floor(Number(task.count ?? 16)) || 16));
    const k = Math.max(1, Math.min(count - 1, Math.floor(Number(task.k ?? 2)) || 2));
    const rng = { s: Math.max(1, Math.floor(Number(task.seed ?? 5)) || 5) >>> 0 };
    const points = gaussianPairs(count, rng);
    const dimension = 2;
    const logVolume = Math.log(Math.PI);
    const psiN = digammaInteger(count);
    const psiK = digammaInteger(k);
    let partial = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeEntities(points, -1, new Set()),
        edges: [],
        description: `Read ${count} samples in ${dimension} dimensions and set the neighbor count k = ${k}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { count, k, dimension, partial: 0, estimate: 0 },
    };
    step += 1;

    for (let i = 0; i < points.length; i += 1) {
        const here = points[i]!;
        const distances = points
            .map((point, index) => ({ index, distance: Math.hypot(point.x - here.x, point.y - here.y) }))
            .filter((entry) => entry.index !== i)
            .sort((a, b) => a.distance - b.distance || a.index - b.index);
        const nearest = distances.slice(0, k);
        const neighbors = new Set(nearest.map((entry) => entry.index));
        yield {
            stepNumber: step,
            entities: makeEntities(points, i, neighbors),
            edges: [],
            description: `Point ${i}: nearest neighbors are ${nearest.map((entry) => entry.index).join(", ")} at distances ${nearest.map((entry) => entry.distance.toFixed(3)).join(", ")}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { count, k, dimension, index: i, partial, estimate: psiN - psiK + logVolume + (dimension / count) * partial },
        };
        step += 1;

        const epsilon = nearest[nearest.length - 1]?.distance ?? 0;
        yield {
            stepNumber: step,
            entities: makeEntities(points, i, neighbors),
            edges: [],
            description: `Set epsilon to the distance to the k-th neighbor: ${epsilon.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { count, k, dimension, index: i, epsilon, partial, estimate: psiN - psiK + logVolume + (dimension / count) * partial },
        };
        step += 1;

        partial += Math.log(Math.max(1e-12, epsilon));
        yield {
            stepNumber: step,
            entities: makeEntities(points, i, neighbors),
            edges: [],
            description: `Add log epsilon = ${Math.log(Math.max(1e-12, epsilon)).toFixed(4)}; the running sum is ${partial.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { count, k, dimension, index: i, epsilon, partial, estimate: psiN - psiK + logVolume + (dimension / count) * partial },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeEntities(points, -1, new Set()),
        edges: [],
        description: `Add the digamma terms: psi(${count}) - psi(${k}) = ${(psiN - psiK).toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { count, k, dimension, psiN, psiK, partial },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(points, -1, new Set()),
        edges: [],
        description: `Add the log of the unit-disk volume, log pi = ${logVolume.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { count, k, dimension, logVolume, partial },
    };
    step += 1;

    const estimate = psiN - psiK + logVolume + (dimension / count) * partial;
    yield {
        stepNumber: step,
        entities: makeEntities(points, -1, new Set()),
        edges: [],
        description: `Accumulate the running estimate: ${estimate.toFixed(4)} nats.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { count, k, dimension, partial, estimate },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(points, -1, new Set()),
        edges: [],
        description: `Done: ${estimate.toFixed(4)} nats estimated; a standard normal in two dimensions has ${Math.log(2 * Math.PI * Math.E).toFixed(4)} nats.`,
        codeLineNumber: 7,
        layout: "point",
        meta: {
            count,
            k,
            dimension,
            partial,
            estimate,
            exactGaussian: Math.log(2 * Math.PI * Math.E),
            points: points.map((p) => ({ x: p.x, y: p.y })),
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Entropy is the average of minus log density, so if you can estimate the density at each sample you can estimate entropy. A nearest-neighbor ball gives a local density estimate for free: the k-th neighbor distance tells you how much volume you needed to capture k points. Dense regions need tiny balls and contribute little entropy; sparse regions need large balls and contribute a lot.",
        invariants: [
            "Each sample contributes exactly one log-radius term.",
            "The k-th neighbor distance is never smaller than the first.",
            "For a fixed sample the estimate is a deterministic function of the k-th neighbor distances.",
        ],
        correctness:
            "Around a sample the expected number of points inside a ball of radius r is about N times the density times the ball volume. Setting that count equal to k and solving for the density gives the maximum-likelihood local estimate k divided by N times the volume. Averaging minus the log of that estimate and using the digamma expansion of the log of N over k yields the estimator evaluated here. It is consistent as N grows and k grows slowly with N.",
        complexityRationale:
            "Each of N samples computes N-1 distances and sorts them, costing O(N^2 log N) time. Only the points and the running sum are stored, O(N) space.",
        uses: [
            "Estimating entropy of embeddings and features without assuming a density family",
            "Independence and mutual-information tests built on entropy estimates",
            "Anomaly scoring where low-density regions carry high entropy contributions",
        ],
        references: [
            "Kozachenko and Leonenko, Sample Estimate of the Entropy of a Random Vector, Problems of Information Transmission 1987",
            "Kraskov, Stogbauer, and Grassberger, Estimating Mutual Information, Physical Review E 2004",
            "Beirlant, Dudewicz, Gyorfi, and van der Meulen, Nonparametric Entropy Estimation: An Overview, 1997",
        ],
        workedExample:
            "With sixteen standard normal points in the plane and k = 2, most k-th neighbor distances are between 0.2 and 1.0. Their average log is about negative one, so the estimate is roughly 2.8 minus 0.7 plus 1.14 minus 0.25, close to the exact 2.84 nats. Increasing k smooths the estimate but biases it upward for small samples.",
    },
    id: "kozachenko-leonenko-entropy",
    name: "Kozachenko-Leonenko Entropy Estimator",
    category: "statistics-probability",
    complexity: { time: "O(N^2 log N)", space: "O(N)" },
    defaultInput: { count: 16, k: 2, seed: 5 },
    visualType: "point",
    run,
    pseudocode: [
        "read N points and the neighbor count k",
        "for each point, find its k nearest neighbors",
        "set epsilon to the distance to the k-th neighbor",
        "add the log of epsilon weighted by the dimension over N",
        "add the digamma of N minus the digamma of k",
        "add the log of the unit-ball volume",
        "accumulate the running entropy estimate",
        "done: report the estimate and compare with the exact entropy",
    ],
};

export default module;
