/**
 * gaussian-copula.ts - Gaussian Copula Sampling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A copula builds a joint distribution with prescribed margins out of a
 * dependence model. The Gaussian copula starts from a correlated normal pair,
 * obtained by multiplying standard normal draws with a Cholesky factor, and
 * then pushes each coordinate through the normal cumulative distribution. The
 * result has uniform margins on the unit square while keeping the normal
 * dependence. Kendall's tau summarizes that dependence and, for this copula,
 * equals (2 / pi) * arcsin(rho).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) to estimate Kendall's tau over n samples
 *   Space: O(n) for the sample pairs
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - The covariance and its Cholesky factor appear as two-by-two grids.
 *   - Later frames plot the samples, first as normals, then after correlation,
 *     then as uniforms.
 *   - Meta records the draws, the transformed pairs, and the tau estimate.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface CopulaInput {
    rho?: number;
    samples?: number;
    seed?: number;
}

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

/** Standard normal cumulative distribution (Abramowitz and Stegun 7.1.26). */
export function normalCdf(x: number): number {
    const sign = x < 0 ? -1 : 1;
    const z = Math.abs(x) / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * z);
    const poly =
        t *
        (0.254829592 +
            t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
    return 0.5 * (1 + sign * (1 - poly * Math.exp(-z * z)));
}

function gridCells(values: number[][]): VisualEntity[] {
    const entities: VisualEntity[] = [];
    values.forEach((row, r) => {
        row.forEach((value, c) => {
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell",
                label: value.toFixed(4),
                value,
                state: "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: r, col: c },
            });
        });
    });
    return entities;
}

function pointNodes(
    xs: number[],
    ys: number[],
    state: EntityState,
    states: EntityState[] | null = null,
): VisualEntity[] {
    return xs.map((x, index) => ({
        id: `sample-${index}`,
        type: "node",
        label: `${index}`,
        value: [x, ys[index] ?? 0],
        state: states ? (states[index] ?? state) : state,
        x,
        y: ys[index] ?? 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** The Gaussian copula generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CopulaInput | null) ?? {};
    const rho = Math.min(0.95, Math.max(-0.95, typeof task.rho === "number" ? task.rho : 0.6));
    const samples = Math.max(
        20,
        Math.min(400, typeof task.samples === "number" ? Math.floor(task.samples) : 120),
    );
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 17;
    const random = mulberry32(seed);
    const scale = Math.sqrt(1 - rho * rho);

    const z: Array<[number, number]> = [];
    for (let i = 0; i < samples; i += 1) {
        const u1 = Math.max(1e-12, random());
        const u2 = random();
        const radius = Math.sqrt(-2 * Math.log(u1));
        z.push([radius * Math.cos(2 * Math.PI * u2), radius * Math.sin(2 * Math.PI * u2)]);
    }
    const correlated: Array<[number, number]> = z.map(([z1, z2]) => [z1, rho * z1 + scale * z2]);
    const uniforms: Array<[number, number]> = correlated.map(([x, y]) => [
        normalCdf(x),
        normalCdf(y),
    ]);

    let concordant = 0;
    let discordant = 0;
    for (let i = 0; i < uniforms.length; i += 1) {
        for (let j = i + 1; j < uniforms.length; j += 1) {
            const product =
                ((uniforms[i]?.[0] ?? 0) - (uniforms[j]?.[0] ?? 0)) *
                ((uniforms[i]?.[1] ?? 0) - (uniforms[j]?.[1] ?? 0));
            if (product > 0) {
                concordant += 1;
            } else if (product < 0) {
                discordant += 1;
            }
        }
    }
    const tau =
        concordant + discordant === 0 ? 0 : (concordant - discordant) / (concordant + discordant);
    const theory = (2 / Math.PI) * Math.asin(rho);

    const baseMeta = { rho, samples, seed };
    let step = 0;

    yield {
        stepNumber: step,
        entities: gridCells([
            [1, rho],
            [rho, 1],
        ]),
        edges: [],
        description: `The target dependence is the two-by-two correlation matrix with rho ${rho}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...baseMeta, cholesky: [], tau: 0, tauTheory: theory },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: gridCells([
            [1, 0],
            [rho, scale],
        ]),
        edges: [],
        description: `Its Cholesky factor is lower triangular with ${rho} below the diagonal and ${scale.toFixed(4)} on it.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: {
            ...baseMeta,
            cholesky: [
                [1, 0],
                [rho, scale],
            ],
            tau: 0,
            tauTheory: theory,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: pointNodes(
            z.map((pair) => pair[0]),
            z.map((pair) => pair[1]),
            "idle",
        ),
        edges: [],
        description: `Draw ${samples} independent standard normal pairs from the seeded generator.`,
        codeLineNumber: 2,
        layout: "point",
        meta: {
            ...baseMeta,
            cholesky: [
                [1, 0],
                [rho, scale],
            ],
            z,
            tau: 0,
            tauTheory: theory,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: pointNodes(
            correlated.map((pair) => pair[0]),
            correlated.map((pair) => pair[1]),
            "comparing",
        ),
        edges: [],
        description: "Multiply each pair by the Cholesky factor to introduce the correlation.",
        codeLineNumber: 3,
        layout: "point",
        meta: {
            ...baseMeta,
            cholesky: [
                [1, 0],
                [rho, scale],
            ],
            z,
            correlated,
            tau: 0,
            tauTheory: theory,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: pointNodes(
            uniforms.map((pair) => pair[0]),
            uniforms.map((pair) => pair[1]),
            "sorted",
        ),
        edges: [],
        description:
            "Apply the normal CDF to each coordinate; the cloud now lives on the unit square with uniform margins.",
        codeLineNumber: 4,
        layout: "point",
        meta: {
            ...baseMeta,
            cholesky: [
                [1, 0],
                [rho, scale],
            ],
            z,
            correlated,
            uniforms,
            tau: 0,
            tauTheory: theory,
        },
    };
    step += 1;

    const pairStates: EntityState[] = uniforms.map(([u, v]) => (v >= u ? "highlight" : "visited"));
    yield {
        stepNumber: step,
        entities: pointNodes(
            uniforms.map((pair) => pair[0]),
            uniforms.map((pair) => pair[1]),
            "sorted",
            pairStates,
        ),
        edges: [],
        description: `Count the pairs: ${concordant} concordant and ${discordant} discordant, so Kendall's tau is ${tau.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: {
            ...baseMeta,
            cholesky: [
                [1, 0],
                [rho, scale],
            ],
            z,
            correlated,
            uniforms,
            tau,
            tauTheory: theory,
            concordant,
            discordant,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: pointNodes(
            uniforms.map((pair) => pair[0]),
            uniforms.map((pair) => pair[1]),
            "path",
        ),
        edges: [],
        description: `Done: the estimate ${tau.toFixed(4)} is close to the theoretical value ${theory.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: {
            ...baseMeta,
            cholesky: [
                [1, 0],
                [rho, scale],
            ],
            z,
            correlated,
            uniforms,
            tau,
            tauTheory: theory,
            concordant,
            discordant,
        },
    };
}

/** The Gaussian copula module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Margins and dependence can be separated. The Gaussian copula keeps the familiar normal dependence structure but replaces the normal margins with uniform ones, so any pair of marginal distributions can be glued on afterward. Practically, you correlate normal draws, then rank-transform each coordinate; the ranks remember the dependence while the values become uniform.",
        invariants: [
            "Both coordinates of every output pair lie strictly between zero and one.",
            "The Cholesky factor satisfies L L-transpose = the correlation matrix.",
            "Kendall's tau of the copula equals (2 / pi) * arcsin(rho).",
        ],
        correctness:
            "If z is standard normal and L L-transpose = Sigma, then L z has covariance Sigma, so the pair is distributed as the bivariate normal with correlation rho. Applying the probability integral transform coordinate-wise maps each margin to a uniform without changing the copula, which is Sklar's theorem in action. The sample tau is a consistent estimator of the population value, and the identity tau = (2 / pi) arcsin(rho) follows from the Gaussian copula's closed-form concordance integral.",
        complexityRationale:
            "Sampling is O(n) for n pairs, but the tau estimate compares every pair of samples, which is O(n^2) time and dominates. Only the n sample pairs are stored, so space is O(n).",
        uses: [
            "Generating correlated synthetic data with arbitrary margins",
            "Dependence modeling in finance and insurance",
            "Simulation studies that need a known rank correlation",
        ],
        references: [
            "Nelsen, An Introduction to Copulas, 2nd edition",
            "Kendall and Stuart, The Advanced Theory of Statistics, Volume 2",
        ],
        workedExample:
            "With rho 0.6 the Cholesky factor is [[1, 0], [0.6, 0.8]]. A draw (1.0, -0.5) becomes (1.0, 0.2), and the normal CDF turns it into (0.841, 0.579). Over many draws the points cluster along the rising diagonal, and tau lands near (2 / pi) * arcsin(0.6), about 0.409.",
    },
    id: "gaussian-copula",
    name: "Gaussian Copula",
    category: "statistics-probability",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { rho: 0.6, samples: 120, seed: 17 },
    visualType: "point",
    run,
    pseudocode: [
        "given a correlation rho and a sample size",
        "factor the correlation matrix into its Cholesky triangle",
        "draw independent standard normal pairs",
        "multiply each pair by the triangle to correlate it",
        "map each coordinate through the normal CDF to a uniform",
        "count concordant and discordant pairs for Kendall's tau",
        "done: return the uniform pairs and their dependence estimate",
    ],
};

export default module;
