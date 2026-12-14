/**
 * heckman-selection-model.ts - Heckman Two-Step Selection Estimator
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * When an outcome is observed only for a selected subgroup, ordinary least
 * squares on that subgroup is biased whenever selection depends on unobservables
 * that also affect the outcome. Heckman's two-step estimator first fits a
 * probit model of selection, then adds the inverse Mills ratio to the outcome
 * regression. That ratio absorbs the selection effect, and its coefficient
 * estimates the covariance between the selection and outcome errors.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * n + n_selected^2) for probit and OLS
 *   Space: O(n) for the observations
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Five bars show the selection coefficients, outcome coefficients, and
 *     the coefficient on the inverse Mills ratio.
 *   - The active stage is highlighted while the rest stay idle.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Matrix = number[][];

/** Deterministic mulberry32 pseudo-random generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** One standard normal draw from two uniforms. */
function normal(rng: () => number): number {
    const u1 = Math.max(rng(), 1e-300);
    const u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** Standard normal density. */
function normalPdf(x: number): number {
    return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

/** Standard normal CDF via the Abramowitz-Stegun erf approximation. */
function normalCdf(x: number): number {
    const sign = x < 0 ? -1 : 1;
    const ax = Math.abs(x) / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * ax);
    const poly =
        ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
            0.254829592) *
        t;
    const erf = sign * (1 - poly * Math.exp(-ax * ax));
    return 0.5 * (1 + erf);
}

/** Solve a dense linear system with partial pivoting. */
function solve(matrix: Matrix, rhs: number[]): number[] {
    const n = rhs.length;
    const a = matrix.map((row, i) => [...row, rhs[i] ?? 0]);
    for (let col = 0; col < n; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < n; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) {
                pivot = row;
            }
        }
        const swap = a[col];
        a[col] = a[pivot] ?? [];
        a[pivot] = swap ?? [];
        const lead = a[col]?.[col] ?? 0;
        if (Math.abs(lead) < 1e-12) {
            continue;
        }
        for (let row = col + 1; row < n; row += 1) {
            const factor = (a[row]?.[col] ?? 0) / lead;
            for (let k = col; k <= n; k += 1) {
                const rowArray = a[row];
                if (rowArray) {
                    rowArray[k] = (rowArray[k] ?? 0) - factor * (a[col]?.[k] ?? 0);
                }
            }
        }
    }
    const x = new Array<number>(n).fill(0);
    for (let row = n - 1; row >= 0; row -= 1) {
        let sum = a[row]?.[n] ?? 0;
        for (let col = row + 1; col < n; col += 1) {
            sum -= (a[row]?.[col] ?? 0) * (x[col] ?? 0);
        }
        const pivot = a[row]?.[row] ?? 0;
        x[row] = Math.abs(pivot) < 1e-12 ? 0 : sum / pivot;
    }
    return x;
}

/** Probit log-likelihood for the selection indicators. */
function probitLogLik(gamma: number[], z: number[], d: number[]): number {
    let total = 0;
    for (let i = 0; i < z.length; i += 1) {
        const index = (gamma[0] ?? 0) + (gamma[1] ?? 0) * (z[i] ?? 0);
        const cdf = Math.min(Math.max(normalCdf(index), 1e-12), 1 - 1e-12);
        total += d[i] === 1 ? Math.log(cdf) : Math.log(1 - cdf);
    }
    return total;
}

/** Bars for the five estimated coefficients. */
function makeBars(values: number[], active: number): VisualEntity[] {
    const names = ["g0", "g1", "b0", "b1", "bMills"];
    return values.map((value, index) => {
        const state: EntityState = index === active ? "highlight" : "idle";
        return {
            id: `coef-${index}`,
            type: "bar",
            label: `${names[index] ?? "c"}=${value.toFixed(3)}`,
            value,
            state,
            x: index,
            y: value,
            width: 1,
            height: Math.abs(value),
            metadata: { index, name: names[index] ?? "c", value },
        };
    });
}

/** The Heckman two-step generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (
            input as {
                n?: number;
                seed?: number;
                gammaTrue?: number[];
                betaTrue?: number[];
                rho?: number;
                sigma?: number;
                iterations?: number;
            } | null
        ) ?? {};
    const n = typeof task.n === "number" ? Math.max(8, task.n) : 60;
    const seed = typeof task.seed === "number" ? task.seed : 3;
    const gammaTrue = Array.isArray(task.gammaTrue) ? task.gammaTrue : [-0.5, 1];
    const betaTrue = Array.isArray(task.betaTrue) ? task.betaTrue : [1, 0.8];
    const rho = typeof task.rho === "number" ? task.rho : 0.6;
    const sigma = typeof task.sigma === "number" ? task.sigma : 1;
    const iterations = typeof task.iterations === "number" ? Math.max(1, task.iterations) : 8;
    const rng = makeRng(seed);

    const z: number[] = [];
    const x: number[] = [];
    const d: number[] = [];
    const y: number[] = [];
    for (let i = 0; i < n; i += 1) {
        const zi = normal(rng);
        const xi = normal(rng);
        const u = normal(rng);
        const v = normal(rng);
        const epsilon = rho * u + Math.sqrt(1 - rho * rho) * v;
        z.push(zi);
        x.push(xi);
        d.push((gammaTrue[0] ?? 0) + (gammaTrue[1] ?? 0) * zi + u > 0 ? 1 : 0);
        y.push((betaTrue[0] ?? 0) + (betaTrue[1] ?? 0) * xi + sigma * epsilon);
    }

    let step = 0;
    let gamma = [0, 0];
    const beta = [0, 0];
    let betaLambda = 0;
    const values = (): number[] => [gamma[0] ?? 0, gamma[1] ?? 0, beta[0] ?? 0, beta[1] ?? 0, betaLambda];

    yield {
        stepNumber: step,
        entities: makeBars(values(), -1),
        edges: [],
        description: `Generated ${n} observations; ${d.filter((value) => value === 1).length} are selected.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, z, x, d, y },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(values(), 0),
        edges: [],
        description: "Initialized the probit coefficients to zero.",
        codeLineNumber: 1,
        layout: "array",
        meta: { gamma: [...gamma] },
    };
    step += 1;

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        const index = z.map((value) => (gamma[0] ?? 0) + (gamma[1] ?? 0) * value);
        const cdf = index.map((value) => Math.min(Math.max(normalCdf(value), 1e-12), 1 - 1e-12));
        yield {
            stepNumber: step,
            entities: makeBars(values(), 0),
            edges: [],
            description: `Newton ${iteration}: linear index and normal CDF evaluated for every observation.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { iteration, gamma: [...gamma], minCdf: Math.min(...cdf) },
        };
        step += 1;

        const gradient = [0, 0];
        const hessian: Matrix = [
            [0, 0],
            [0, 0],
        ];
        for (let i = 0; i < n; i += 1) {
            const phi = normalPdf(index[i] ?? 0);
            const c = cdf[i] ?? 0.5;
            let g: number;
            let h: number;
            if (d[i] === 1) {
                g = phi / c;
                h = g * ((index[i] ?? 0) + g);
            } else {
                const m = phi / (1 - c);
                g = -m;
                h = m * (m - (index[i] ?? 0));
            }
            const covariates = [1, z[i] ?? 0];
            for (let a = 0; a < 2; a += 1) {
                gradient[a] = (gradient[a] ?? 0) + g * (covariates[a] ?? 0);
                for (let b = 0; b < 2; b += 1) {
                    const row = hessian[a];
                    if (row) {
                        row[b] = (row[b] ?? 0) + h * (covariates[a] ?? 0) * (covariates[b] ?? 0);
                    }
                }
            }
        }
        yield {
            stepNumber: step,
            entities: makeBars(values(), 0),
            edges: [],
            description: `Gradient (${gradient.map((v) => v.toFixed(4)).join(", ")}) and information accumulated.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { iteration, gradient, hessian },
        };
        step += 1;

        const direction = solve(hessian, gradient);
        const current = probitLogLik(gamma, z, d);
        let scale = 1;
        let candidate = gamma.map((value, i) => value + scale * (direction[i] ?? 0));
        for (let attempt = 0; attempt < 10; attempt += 1) {
            if (probitLogLik(candidate, z, d) >= current) {
                break;
            }
            scale /= 2;
            candidate = gamma.map((value, i) => value + scale * (direction[i] ?? 0));
        }
        gamma = candidate;
        yield {
            stepNumber: step,
            entities: makeBars(values(), 0),
            edges: [],
            description: `Newton step of size ${scale.toFixed(4)}; log-likelihood ${probitLogLik(gamma, z, d).toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { iteration, gamma: [...gamma], logLik: probitLogLik(gamma, z, d), scale },
        };
        step += 1;
    }

    const mills: number[] = [];
    const selected: number[] = [];
    for (let i = 0; i < n; i += 1) {
        if (d[i] !== 1) {
            continue;
        }
        const index = (gamma[0] ?? 0) + (gamma[1] ?? 0) * (z[i] ?? 0);
        const cdf = Math.min(Math.max(normalCdf(index), 1e-12), 1 - 1e-12);
        mills.push(normalPdf(index) / cdf);
        selected.push(i);
    }
    yield {
        stepNumber: step,
        entities: makeBars(values(), 4),
        edges: [],
        description: `Inverse Mills ratio computed for ${selected.length} selected observations; mean ${(mills.reduce((s, v) => s + v, 0) / Math.max(1, mills.length)).toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { gamma: [...gamma], selected: selected.length, meanMills: mills.reduce((s, v) => s + v, 0) / Math.max(1, mills.length) },
    };
    step += 1;

    const design: Matrix = selected.map((i, k) => [1, x[i] ?? 0, mills[k] ?? 0]);
    const response = selected.map((i) => y[i] ?? 0);
    const gram: Matrix = Array.from({ length: 3 }, (_, a) =>
        Array.from({ length: 3 }, (_, b) =>
            design.reduce((sum, row) => sum + (row[a] ?? 0) * (row[b] ?? 0), 0),
        ),
    );
    const rhs = Array.from({ length: 3 }, (_, a) =>
        design.reduce((sum, row, k) => sum + (row[a] ?? 0) * (response[k] ?? 0), 0),
    );
    const ols = solve(gram, rhs);
    beta[0] = ols[0] ?? 0;
    beta[1] = ols[1] ?? 0;
    betaLambda = ols[2] ?? 0;
    yield {
        stepNumber: step,
        entities: makeBars(values(), 3),
        edges: [],
        description: `Outcome regression on x and the Mills ratio: b0=${(beta[0] ?? 0).toFixed(4)}, b1=${(beta[1] ?? 0).toFixed(4)}, bMills=${betaLambda.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { beta: [...beta], betaLambda, ols },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(values(), -1),
        edges: [],
        description: `Done: selection (${gamma.map((v) => v.toFixed(3)).join(", ")}) and outcome (${(beta[0] ?? 0).toFixed(3)}, ${(beta[1] ?? 0).toFixed(3)}) with Mills coefficient ${betaLambda.toFixed(3)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { gamma: [...gamma], beta: [...beta], betaLambda },
    };
}

/** The Heckman selection module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "People who appear in a data set are not a random sample. If the same unobserved traits that push someone into the sample also raise the outcome, the observed outcomes look better or worse than they truly are. The Mills ratio measures how strongly a selected observation is pulled by selection, and adding it to the regression lets the other coefficients be estimated as if selection had not happened.",
        invariants:
            [
                "The probit coefficients maximize the likelihood of the observed selection indicators.",
                "Each selected observation contributes the inverse Mills ratio evaluated at its own probit index.",
                "The outcome regression includes the Mills ratio so that its error is mean zero among the selected.",
            ],
        correctness:
            "Under joint normality of the selection and outcome errors, the conditional mean of the outcome given selection and covariates is beta x plus sigma_uv times the inverse Mills ratio. Regressing on x and the estimated ratio therefore consistently estimates beta once the probit index is consistent. The probit maximum likelihood estimator is consistent, and the two-step standard errors follow from the usual M-estimation argument.",
        complexityRationale:
            "Each Newton iteration forms a two by two information matrix by scanning n observations, so the probit stage is linear per iteration. The outcome stage solves a three by three system built from the selected rows. Memory is linear in the sample size.",
        uses: [
            "Wage equations corrected for labor-force participation",
            "Treatment-effect estimation with nonrandom take-up",
            "Demand models where only positive purchases are recorded",
        ],
        references: [
            "Heckman, Sample Selection Bias as a Specification Error, Econometrica 1979",
            "Greene, Econometric Analysis, Chapter 19",
        ],
        workedExample:
            "With a positive rho the unobservables that make selection more likely also raise the outcome, so the Mills coefficient is positive. Ignoring it would overstate the intercept and bias the slope, while the two-step fit attributes that shift to the Mills term and recovers the outcome coefficients.",
    },
    id: "heckman-selection-model",
    name: "Heckman Selection Model",
    category: "statistics-probability",
    complexity: { time: "O(iterations * n + n_selected^2)", space: "O(n)" },
    defaultInput: { n: 60, seed: 3, gammaTrue: [-0.5, 1], betaTrue: [1, 0.8], rho: 0.6, sigma: 1, iterations: 8 },
    visualType: "array",
    run,
    pseudocode: [
        "generate the selection and outcome covariates",
        "initialize the probit coefficients",
        "compute the linear index and normal CDF for every observation",
        "accumulate the probit gradient and Hessian from the inverse Mills ratio",
        "update the selection coefficients by a Newton step",
        "compute the inverse Mills ratio for every selected observation",
        "regress the observed outcome on its covariates plus that ratio",
        "done: report the selection and outcome coefficients",
    ],
};

export default module;
