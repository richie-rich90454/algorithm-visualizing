/**
 * ratio-of-uniforms.ts - Ratio of Uniforms Sampling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The ratio-of-uniforms method samples from a density f without needing a
 * normalized constant. If u is uniform on [0, sqrt(sup f)] and v is uniform on
 * an interval covering the support of x times u, then the point (u, v) lies in
 * the region under the curve sqrt(f(v/u)); accepting only those points and
 * returning x = v/u produces exactly a draw from f. It is a rejection method
 * whose acceptance region is defined by the square root of the density, which
 * often has a simple bound even when f is awkward.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(proposals) expected, with a constant expected number per draw
 *   Space: O(1) beyond the accepted samples kept for the summary
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the drawn u, v, the accepted x, and the running moments.
 *   - Each proposal is either an accept frame or a reject frame.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface RouInput {
    proposals?: number;
    seed?: number;
}

function makeRng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        return (s + 0.5) / 4294967296;
    };
}

function bars(values: number[], labels: string[]): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${labels[index]}=${value.toFixed(4)}`,
        value,
        state: index === 0 ? ("highlight" as const) : ("idle" as const),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RouInput | null) ?? {};
    const proposals = Math.max(10, Math.min(4000, Math.floor(Number(task.proposals ?? 200)) || 200));
    const seed = Math.max(1, Math.floor(Number(task.seed ?? 123)) || 123);
    const rng = makeRng(seed);

    let accepted = 0;
    let mean = 0;
    let m2 = 0;

    let step = 0;
    yield {
        stepNumber: step,
        entities: bars([1, 1], ["bound c", "v max"]),
        edges: [],
        description: "Target density is the unit-rate exponential; its square root is bounded by one and v lies in [0, 1].",
        codeLineNumber: 0,
        layout: "array",
        meta: { bound: 1, vMax: 1, proposals: 0, accepted: 0, mean: 0, variance: 0 },
    };
    step += 1;

    for (let i = 0; i < proposals; i += 1) {
        const u = rng();
        const v = rng();
        yield {
            stepNumber: step,
            entities: bars([u, v], ["u", "v"]),
            edges: [],
            description: `Proposal ${i + 1}: drew u = ${u.toFixed(4)} and v = ${v.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { u, v, index: i, accepted, mean, variance: accepted > 1 ? m2 / (accepted - 1) : 0 },
        };
        step += 1;

        const density = Math.exp(-(v / u));
        const hit = u > 0 && u * u <= density;
        if (hit) {
            const x = v / u;
            accepted += 1;
            const delta = x - mean;
            mean += delta / accepted;
            m2 += delta * (x - mean);
            yield {
                stepNumber: step,
                entities: bars([x, mean], ["x", "mean"]),
                edges: [],
                description: `Accepted x = v/u = ${x.toFixed(4)} because u squared ${(u * u).toFixed(4)} is at most the density ${density.toFixed(4)}.`,
                codeLineNumber: 2,
                layout: "array",
                meta: { u, v, x, index: i, accepted, mean, variance: accepted > 1 ? m2 / (accepted - 1) : 0 },
            };
        } else {
            yield {
                stepNumber: step,
                entities: bars([u * u, density], ["u squared", "density"]),
                edges: [],
                description: `Rejected: u squared ${(u * u).toFixed(4)} exceeds the density ${density.toFixed(4)} at x = ${(v / u).toFixed(4)}.`,
                codeLineNumber: 3,
                layout: "array",
                meta: { u, v, index: i, accepted, mean, variance: accepted > 1 ? m2 / (accepted - 1) : 0 },
            };
        }
        step += 1;
    }

    const variance = accepted > 1 ? m2 / (accepted - 1) : 0;
    yield {
        stepNumber: step,
        entities: bars([mean, variance, accepted / proposals], ["mean", "variance", "acceptance"]),
        edges: [],
        description: `Summarized ${accepted} accepted samples: mean ${mean.toFixed(4)} and variance ${variance.toFixed(4)} (the exponential has both equal to one).`,
        codeLineNumber: 4,
        layout: "array",
        meta: { proposals, accepted, acceptanceRate: accepted / proposals, mean, variance },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars([accepted / proposals, mean], ["acceptance rate", "mean"]),
        edges: [],
        description: `Done after ${proposals} proposals: acceptance rate ${(accepted / proposals).toFixed(4)}, mean ${mean.toFixed(4)}, variance ${variance.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { proposals, accepted, acceptanceRate: accepted / proposals, mean, variance },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Rejection sampling needs an envelope around the density. The ratio-of-uniforms method instead looks at the curve given by the square root of the density: if you throw darts uniformly into a box and keep the ones that land under that curve, the horizontal coordinate of a kept dart has exactly the target distribution. Because the square root is flatter than the density itself, a tight box is often easy to find.",
        invariants: [
            "Every accepted sample satisfies u squared at most f(v/u), with u positive.",
            "Accepted x values are v/u, so they lie in the support of the density.",
            "The acceptance probability is the area under the square-root curve divided by the box area.",
        ],
        correctness:
            "Change variables from x to (u, v) with v = u x. The Jacobian of the map is u, so the joint density of (u, v) proportional to f(x) becomes proportional to u f(v/u). The region 0 <= u <= sqrt(f(v/u)) has area equal to the integral of sqrt(f) squared over x, and sampling uniformly inside it, then projecting to x = v/u, gives density proportional to f. Normalizing f is unnecessary because the projection only depends on ratios.",
        complexityRationale:
            "Each proposal costs a few arithmetic operations, and the expected number of proposals per accepted sample is the reciprocal of the acceptance probability, a constant for a fixed density. The running mean and variance use constant memory, so time is O(proposals) expected and space is O(1).",
        uses: [
            "Sampling from unnormalized densities in Bayesian inference",
            "Random variate generation when the envelope of the density is unknown",
            "Simulation studies that need reproducible draws from a custom distribution",
        ],
        references: [
            "Kinderman and Monahan, Computer Generation of Random Variables Using the Ratio of Uniform Deviates, 1977",
            "Devroye, Non-Uniform Random Variate Generation, Chapter 2, 1986",
        ],
        workedExample:
            "For the exponential density f(x) = exp(-x) on x >= 0, the square root is bounded by one, so draw u and v from the unit square. If u = 0.6 and v = 0.2, then u squared is 0.36 and f(1/3) is about 0.72, so the point is accepted and contributes x = 1/3.",
    },
    id: "ratio-of-uniforms",
    name: "Ratio of Uniforms Sampling",
    category: "statistics-probability",
    complexity: { time: "O(proposals) expected", space: "O(1)" },
    defaultInput: { proposals: 200, seed: 123 },
    visualType: "array",
    run,
    pseudocode: [
        "set the bounding constant to one and the v-interval to zero through one",
        "draw u and v uniformly from their intervals",
        "accept x = v over u when u squared is at most the density at x",
        "otherwise reject the proposal and continue",
        "summarize the accepted samples with their mean and variance",
        "done: report the acceptance rate, mean, and variance",
    ],
};

export default module;
