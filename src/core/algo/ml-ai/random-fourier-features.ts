/**
 * random-fourier-features.ts - Random Fourier Features for Kernel Approximation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Random Fourier features approximate a shift-invariant kernel with an inner
 * product of a small random feature map. Bochner's theorem says the kernel is
 * the Fourier transform of a nonnegative measure, so for the Gaussian kernel
 * with bandwidth sigma we can draw frequencies omega from a normal distribution
 * with variance 1/sigma^2 and phases b uniformly on [0, 2*pi]. The map
 * z(x) = sqrt(2/D) * cos(omega . x + b) then satisfies
 * E[z(x) . z(y)] = exp(-||x - y||^2 / (2 sigma^2)). Averaging D such features
 * gives a low-variance, data-independent estimate of the kernel.
 *
 * Every random draw comes from a seeded generator, so a given seed always
 * produces the same frames.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(D) to build D features for one pair
 *   Space: O(D) for the feature contributions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per feature contribution z_i(x) * z_i(y).
 *   - The running estimate is the sum of the bars, shown against the exact value.
 *   - meta records the sampled frequency, phase, features, and error.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface RffInput {
    pair?: [number, number];
    sigma?: number;
    dim?: number;
    seed?: number;
}

/** Small, fast, seedable 32-bit generator. */
function mulberry32(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Standard normal draw from two uniforms (Box-Muller). */
function normal(rng: () => number): number {
    const u1 = Math.max(rng(), 1e-12);
    const u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** Feature contributions drawn so far. */
function makeBars(contributions: number[], active: number): VisualEntity[] {
    return contributions.map((value, index) => {
        const state: EntityState = index === active ? "highlight" : "sorted";
        return {
            id: `feature-${index}`,
            type: "bar" as const,
            label: `f${index + 1}=${value.toFixed(3)}`,
            value,
            state,
            x: index,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, contribution: value },
        };
    });
}

/** The random Fourier feature generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RffInput | null) ?? {};
    const px = task.pair?.[0] ?? 0.7;
    const py = task.pair?.[1] ?? -0.4;
    const sigma = typeof task.sigma === "number" && task.sigma > 0 ? task.sigma : 1;
    const dim = typeof task.dim === "number" ? Math.max(1, Math.floor(task.dim)) : 4;
    const seed = typeof task.seed === "number" ? task.seed : 12345;

    const exact = Math.exp(-((px - py) * (px - py)) / (2 * sigma * sigma));
    const rng = mulberry32(seed);
    const scale = Math.sqrt(2 / dim);
    const contributions: number[] = [];
    let estimate = 0;
    let step = 0;

    const emit = (
        line: number,
        description: string,
        active: number,
        extra: Record<string, number | string>,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(contributions, active),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                x: px,
                y: py,
                sigma,
                dim,
                seed,
                exact,
                estimate,
                error: estimate - exact,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `Approximating the Gaussian kernel between ${px} and ${py} with ${dim} random features (sigma ${sigma}).`, -1, {});

    for (let i = 0; i < dim; i += 1) {
        yield emit(1, `Feature ${i + 1} of ${dim}.`, -1, { index: i });
        const omega = normal(rng) / sigma;
        yield emit(2, `Drew frequency omega = ${omega.toFixed(4)} from N(0, 1/sigma^2).`, -1, { index: i, omega });
        const phase = 2 * Math.PI * rng();
        yield emit(3, `Drew phase b = ${phase.toFixed(4)} uniformly from [0, 2*pi].`, -1, { index: i, omega, phase });
        const zx = scale * Math.cos(omega * px + phase);
        const zy = scale * Math.cos(omega * py + phase);
        yield emit(4, `Features z(x) = ${zx.toFixed(4)}, z(y) = ${zy.toFixed(4)}.`, -1, { index: i, omega, phase, zx, zy });
        const contribution = zx * zy;
        contributions.push(contribution);
        estimate += contribution;
        yield emit(5, `Contribution ${contribution.toFixed(4)}; running estimate ${estimate.toFixed(4)} versus exact ${exact.toFixed(4)}.`, i, {
            index: i,
            omega,
            phase,
            zx,
            zy,
            contribution,
        });
    }

    yield emit(6, `Finished with estimate ${estimate.toFixed(4)} and exact kernel ${exact.toFixed(4)} (error ${(estimate - exact).toFixed(4)}).`, -1, {});
}

/** The random Fourier features module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Many learning algorithms only need the kernel between two points, not the points themselves. Random Fourier features build a finite vector for each point so that the dot product of two vectors approximates the kernel. The trick comes from Bochner's theorem: a shift-invariant kernel is the Fourier transform of a probability distribution, so averaging cosine waves at frequencies drawn from that distribution reproduces the kernel in expectation.",
        invariants: [
            "The frequency distribution depends only on the kernel family and bandwidth, never on the data.",
            "Each feature has expected value zero and the expected product of two features equals the corresponding kernel term.",
            "The estimate is the sum of the per-feature products, so adding a feature changes it by exactly that product.",
        ],
        correctness:
            "For the Gaussian kernel the Fourier transform is a normal distribution with variance 1/sigma^2. Drawing omega from it and b uniformly gives E[cos(omega x + b) cos(omega y + b)] = cos(omega (x - y)) after averaging over b, and averaging over omega yields the kernel by the characteristic function identity. Scaling by 2/D and summing D independent features is therefore an unbiased Monte Carlo estimate of the kernel.",
        complexityRationale:
            "Building D features costs one cosine and one dot product each, so O(D) time and O(D) space for the contributions. No data matrix is stored, which is the point of the approximation.",
        uses: [
            "Scaling kernel methods and Gaussian processes to large data sets",
            "Cheap nonlinear features before a linear model",
            "Approximate nearest-neighbor search with kernelized hashing",
        ],
        references: [
            "Rahimi and Recht, Random Features for Large-Scale Kernel Machines, NeurIPS, 2007",
            "Bochner, Lectures on Fourier Integrals, Princeton University Press, 1959",
        ],
        workedExample:
            "For x = 0.7, y = -0.4, and sigma = 1 the exact kernel is exp(-1.21/2) = 0.546. With four seeded features the estimate is typically within a few tenths; with a few hundred features the error falls below a few hundredths.",
    },
    id: "random-fourier-features",
    name: "Random Fourier Features",
    category: "ml-ai",
    complexity: { time: "O(D)", space: "O(D)" },
    defaultInput: { pair: [0.7, -0.4], sigma: 1, dim: 4, seed: 12345 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the pair (x, y), bandwidth sigma, feature count D, and a seeded generator",
        "for i = 1 to D",
        "draw frequency omega_i from a normal distribution with variance 1/sigma^2",
        "draw phase b_i uniformly from [0, 2*pi]",
        "compute features z_i(x) = sqrt(2/D) * cos(omega_i * x + b_i) and z_i(y)",
        "accumulate the kernel estimate as the sum of z_i(x) * z_i(y)",
        "done: compare the estimate with the exact RBF kernel exp(-(x-y)^2 / (2 sigma^2))",
    ],
};

export default module;
