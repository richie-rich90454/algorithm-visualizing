/**
 * student-t-copula.ts - Student-t Copula Sampling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The t copula is the dependence structure of the multivariate t distribution
 * with its margins removed. Draw a correlated normal pair, divide it by the
 * square root of an independent chi-square variate over its degrees of freedom,
 * then push each coordinate through the univariate t CDF. The result has
 * uniform margins, symmetric dependence, and, unlike the Gaussian copula,
 * positive tail dependence: extreme values arrive together more often than
 * they would under normality.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * nu) to draw n samples with nu degrees of freedom
 *   Space: O(n) for the sample pairs
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The correlation matrix and its Cholesky factor appear as two-by-two grids.
 *   - Later frames plot the normal pairs, the chi-square weights, the t pairs,
 *     and the transformed uniforms on the unit square.
 *   - Meta records the empirical and theoretical tail dependence.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface CopulaInput {
    rho?: number;
    nu?: number;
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

/** Natural log of the gamma function (Lanczos approximation). */
function logGamma(x: number): number {
    const coefficients = [
        76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155,
        0.1208650973866179e-2, -0.5395239384953e-5,
    ];
    let y = x;
    let temp = x + 5.5;
    temp -= (x + 0.5) * Math.log(temp);
    let series = 1.000000000190015;
    for (const coefficient of coefficients) {
        y += 1;
        series += coefficient / y;
    }
    return -temp + Math.log((2.5066282746310005 * series) / x);
}

/** Continued fraction for the incomplete beta function (Lentz's method). */
function betaContinuedFraction(a: number, b: number, x: number): number {
    const tiny = 1e-300;
    const qab = a + b;
    const qap = a + 1;
    const qam = a - 1;
    let c = 1;
    let d = 1 - (qab * x) / qap;
    if (Math.abs(d) < tiny) {
        d = tiny;
    }
    d = 1 / d;
    let h = d;
    for (let m = 1; m <= 200; m += 1) {
        const m2 = 2 * m;
        let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
        d = 1 + aa * d;
        if (Math.abs(d) < tiny) {
            d = tiny;
        }
        c = 1 + aa / c;
        if (Math.abs(c) < tiny) {
            c = tiny;
        }
        d = 1 / d;
        h *= d * c;
        aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
        d = 1 + aa * d;
        if (Math.abs(d) < tiny) {
            d = tiny;
        }
        c = 1 + aa / c;
        if (Math.abs(c) < tiny) {
            c = tiny;
        }
        d = 1 / d;
        const delta = d * c;
        h *= delta;
        if (Math.abs(delta - 1) < 3e-12) {
            break;
        }
    }
    return h;
}

/** Regularized incomplete beta function I_x(a, b). */
function incompleteBeta(a: number, b: number, x: number): number {
    if (x <= 0) {
        return 0;
    }
    if (x >= 1) {
        return 1;
    }
    const front = Math.exp(
        logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x),
    );
    return x < (a + 1) / (a + b + 2)
        ? (front * betaContinuedFraction(a, b, x)) / a
        : 1 - (front * betaContinuedFraction(b, a, 1 - x)) / b;
}

/** Student-t cumulative distribution with nu degrees of freedom. */
export function tCdf(t: number, nu: number): number {
    const x = nu / (nu + t * t);
    const tail = 0.5 * incompleteBeta(nu / 2, 0.5, x);
    return t > 0 ? 1 - tail : tail;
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

function pointNodes(xs: number[], ys: number[], state: EntityState): VisualEntity[] {
    return xs.map((x, index) => ({
        id: `sample-${index}`,
        type: "node",
        label: `${index}`,
        value: [x, ys[index] ?? 0],
        state,
        x,
        y: ys[index] ?? 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

/** The Student-t copula generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as CopulaInput | null) ?? {};
    const rho = Math.min(0.95, Math.max(-0.95, typeof task.rho === "number" ? task.rho : 0.5));
    const nu = Math.max(2, Math.min(30, typeof task.nu === "number" ? Math.floor(task.nu) : 4));
    const samples = Math.max(
        50,
        Math.min(4000, typeof task.samples === "number" ? Math.floor(task.samples) : 2000),
    );
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 11;
    const random = mulberry32(seed);
    const scale = Math.sqrt(1 - rho * rho);
    const shown = Math.min(samples, 150);

    const normalPairs: Array<[number, number]> = [];
    const weights: number[] = [];
    const tPairs: Array<[number, number]> = [];
    const uniforms: Array<[number, number]> = [];

    for (let i = 0; i < samples; i += 1) {
        const u1 = Math.max(1e-12, random());
        const u2 = random();
        const radius = Math.sqrt(-2 * Math.log(u1));
        const z1 = radius * Math.cos(2 * Math.PI * u2);
        const z2 = radius * Math.sin(2 * Math.PI * u2);
        const c1 = z1;
        const c2 = rho * z1 + scale * z2;
        let chiSquare = 0;
        let drawn = 0;
        while (drawn < nu) {
            const a = Math.max(1e-12, random());
            const b = random();
            const r = Math.sqrt(-2 * Math.log(a));
            chiSquare += r * r * Math.cos(2 * Math.PI * b) ** 2;
            drawn += 1;
            if (drawn < nu) {
                chiSquare += r * r * Math.sin(2 * Math.PI * b) ** 2;
                drawn += 1;
            }
        }
        const shrink = Math.sqrt(chiSquare / nu);
        const t1 = c1 / shrink;
        const t2 = c2 / shrink;
        normalPairs.push([c1, c2]);
        weights.push(chiSquare);
        tPairs.push([t1, t2]);
        uniforms.push([tCdf(t1, nu), tCdf(t2, nu)]);
    }

    const tailTheory = 2 * tCdf(-Math.sqrt(((nu + 1) * (1 - rho)) / (1 + rho)), nu + 1);
    const threshold = 0.9;
    let exceed = 0;
    let both = 0;
    for (const [u, v] of uniforms) {
        const extremeU = u > threshold;
        const extremeV = v > threshold;
        if (extremeU) {
            exceed += 1;
        }
        if (extremeU && extremeV) {
            both += 1;
        }
    }
    const tailEmpirical = exceed === 0 ? 0 : both / exceed;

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
    const tauTheory = (2 / Math.PI) * Math.asin(rho);

    const baseMeta = { rho, nu, samples, seed, tailTheory, tau, tauTheory };
    let step = 0;

    yield {
        stepNumber: step,
        entities: gridCells([
            [1, rho],
            [rho, 1],
        ]),
        edges: [],
        description: `The target dependence is the two-by-two correlation matrix with rho ${rho} and ${nu} degrees of freedom.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...baseMeta, phase: "correlation", cholesky: [] },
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
            phase: "cholesky",
            cholesky: [
                [1, 0],
                [rho, scale],
            ],
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: pointNodes(
            normalPairs.slice(0, shown).map((pair) => pair[0]),
            normalPairs.slice(0, shown).map((pair) => pair[1]),
            "idle",
        ),
        edges: [],
        description: `Draw ${samples} correlated normal pairs from the seeded generator.`,
        codeLineNumber: 2,
        layout: "point",
        meta: { ...baseMeta, phase: "normals" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: weights.slice(0, shown).map((value, index) => ({
            id: `bar-${index}`,
            type: "bar" as const,
            label: value.toFixed(3),
            value,
            state: "comparing" as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        })),
        edges: [],
        description: `Each pair is divided by sqrt(chi-square / ${nu}); the chi-square weights are drawn from ${nu} squared normals.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { ...baseMeta, phase: "weights", meanWeight: nu },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: pointNodes(
            tPairs.slice(0, shown).map((pair) => pair[0]),
            tPairs.slice(0, shown).map((pair) => pair[1]),
            "comparing",
        ),
        edges: [],
        description: "Dividing the correlated normals by the scaled chi-square gives heavier-tailed t pairs.",
        codeLineNumber: 4,
        layout: "point",
        meta: { ...baseMeta, phase: "t" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: pointNodes(
            uniforms.slice(0, shown).map((pair) => pair[0]),
            uniforms.slice(0, shown).map((pair) => pair[1]),
            "sorted",
        ),
        edges: [],
        description: "Apply the t CDF to each coordinate; the cloud now lives on the unit square with uniform margins.",
        codeLineNumber: 5,
        layout: "point",
        meta: { ...baseMeta, phase: "uniforms" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: [
            {
                id: "bar-empirical",
                type: "bar",
                label: tailEmpirical.toFixed(3),
                value: tailEmpirical,
                state: "comparing",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { threshold },
            },
            {
                id: "bar-theory",
                type: "bar",
                label: tailTheory.toFixed(3),
                value: tailTheory,
                state: "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { threshold },
            },
        ],
        edges: [],
        description: `Above the ${threshold} threshold, ${both} of ${exceed} exceedances are joint, giving tail dependence ${tailEmpirical.toFixed(3)} against the theoretical ${tailTheory.toFixed(3)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { ...baseMeta, phase: "tail", tailEmpirical, exceed, both },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: pointNodes(
            uniforms.slice(0, shown).map((pair) => pair[0]),
            uniforms.slice(0, shown).map((pair) => pair[1]),
            "path",
        ),
        edges: [],
        description: "Done: the t copula keeps the symmetric dependence but adds upper and lower tail dependence that the Gaussian copula lacks.",
        codeLineNumber: 7,
        layout: "point",
        meta: { ...baseMeta, phase: "done", tailEmpirical },
    };
}

/** The Student-t copula module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Correlation alone does not describe how two variables behave in the extremes. The t copula builds dependence from a shared chi-square shock: when that shock is small, both coordinates are inflated together, so very large values tend to arrive in pairs. Fewer degrees of freedom means a heavier tail and stronger clustering of extremes.",
        invariants: [
            "Both coordinates of every output pair lie strictly between zero and one.",
            "The dependence is exchangeable and symmetric: the lower and upper tail dependence are equal.",
            "The theoretical tail dependence is 2 t_{nu+1}(-sqrt((nu + 1)(1 - rho) / (1 + rho))).",
        ],
        correctness:
            "A multivariate t vector is a normal vector divided by the square root of an independent chi-square over its degrees of freedom. Affine transformation of the normal part gives the target correlation, and the chi-square divisor is shared by both coordinates, which is what creates the tail dependence. Applying the univariate t CDF to each margin removes it, leaving the copula by Sklar's theorem. The tail dependence formula follows from the regular variation of the t density, and the empirical ratio of joint to marginal exceedances estimates it consistently.",
        complexityRationale:
            "Each sample consumes a constant number of uniforms plus nu squared normals, so n samples cost O(n nu) time. Only the n pairs are stored, giving O(n) space.",
        uses: [
            "Modeling joint extremes in finance and insurance",
            "Stress testing where crashes coincide",
            "Comparing tail behavior with the Gaussian copula",
        ],
        references: [
            "Nelsen, An Introduction to Copulas, 2nd edition",
            "Demarta and McNeil, The t Copula and Related Copulas, International Statistical Review, 2005",
            "Embrechts, McNeil, and Straumann, Correlation and Dependence in Risk Management",
        ],
        workedExample:
            "With rho 0.5 and four degrees of freedom the tail dependence is 2 t_5(-1.291), about 0.25. That means a quarter of the observations beyond the ninetieth percentile in one coordinate also exceed it in the other, while a Gaussian copula with the same correlation would give almost zero.",
    },
    id: "student-t-copula",
    name: "Student-t Copula",
    category: "statistics-probability",
    complexity: { time: "O(n nu)", space: "O(n)" },
    defaultInput: { rho: 0.5, nu: 4, samples: 2000, seed: 11 },
    visualType: "point",
    run,
    pseudocode: [
        "given a correlation rho, degrees of freedom nu, and a sample size",
        "factor the correlation matrix into its Cholesky triangle",
        "draw independent standard normal pairs and correlate them",
        "draw a shared chi-square weight from nu squared normals",
        "divide the correlated pair by sqrt(weight / nu)",
        "map each coordinate through the t CDF to a uniform",
        "estimate tail dependence as joint over marginal exceedances",
        "done: compare the estimate with the theoretical value",
    ],
};

export default module;
