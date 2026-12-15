/**
 * deviance-information-criterion.ts - Deviance Information Criterion (DIC)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * DIC is a Bayesian model-selection score that balances fit against effective
 * complexity. It draws parameter samples from the posterior, evaluates the
 * deviance (minus twice the log likelihood) at each draw, and compares the
 * average deviance with the deviance at the posterior mean. The gap estimates
 * the effective number of parameters, and DIC adds that penalty to the average
 * deviance. Smaller DIC means a better trade-off between fit and complexity.
 *
 * This demonstration uses a normal mean model with unit variance and a flat
 * prior, so the posterior is normal around the sample mean. A seeded generator
 * makes the draws reproducible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S * n) for S posterior draws and n data points
 *   Space: O(S + n) for the stored draws and deviances
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the data, then each posterior draw, then each deviance.
 *   - The current draw is yellow; the final summary bars are green.
 *   - meta carries every sample, deviance, and the final DIC pieces.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_DATA = [-0.5, 0.2, 0.8, 1.1, -0.3, 0.5, 0.9, 0.1, 0.4, -0.6];

/** Deterministic linear congruential generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

/** One standard normal draw by the Box-Muller transform. */
function standardNormal(rng: () => number): number {
    const u1 = Math.max(1e-12, rng());
    const u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** Build bars for a list of values. */
function makeBars(values: number[], active: number, done: boolean): VisualEntity[] {
    return values.map((value, index) => {
        let state: EntityState = "idle";
        if (done) {
            state = "sorted";
        } else if (index === active) {
            state = "comparing";
        }
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `${index + 1}:${value.toFixed(4)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, value },
        };
    });
}

/** The DIC generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { data?: number[]; draws?: number; seed?: number } | null) ?? {};
    const data =
        Array.isArray(task.data) && task.data.length > 0
            ? task.data.map((value) => Number(value)).filter((value) => Number.isFinite(value))
            : DEFAULT_DATA;
    const n = Math.max(1, data.length);
    const draws = Math.min(60, Math.max(4, Math.floor(Number(task.draws ?? 12)) || 12));
    const seed = Math.floor(Number(task.seed ?? 42)) || 42;
    const rng = makeRng(seed);
    const sampleMean = data.reduce((sum, value) => sum + value, 0) / n;
    const posteriorSd = 1 / Math.sqrt(n);

    const samples: number[] = [];
    for (let s = 0; s < draws; s += 1) {
        samples.push(sampleMean + posteriorSd * standardNormal(rng));
    }
    const deviance = (theta: number): number =>
        data.reduce((sum, value) => sum + (value - theta) ** 2, 0);
    const deviances = samples.map(deviance);
    const dBar = deviances.reduce((sum, value) => sum + value, 0) / draws;
    const thetaBar = samples.reduce((sum, value) => sum + value, 0) / draws;
    const dThetaBar = deviance(thetaBar);
    const pD = dBar - dThetaBar;
    const dic = dBar + pD;

    const meta = (phase: string, extra: Record<string, number | string | number[] | boolean> = {}) => ({
        phase,
        n,
        draws,
        seed,
        data: [...data],
        samples: samples.map((value) => Number(value.toFixed(6))),
        deviances: deviances.map((value) => Number(value.toFixed(6))),
        dBar: Number(dBar.toFixed(6)),
        thetaBar: Number(thetaBar.toFixed(6)),
        dThetaBar: Number(dThetaBar.toFixed(6)),
        pD: Number(pD.toFixed(6)),
        dic: Number(dic.toFixed(6)),
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(data, -1, false),
        edges: [],
        description: `Read ${n} data points and plan ${draws} posterior draws with seed ${seed}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta("setup", { posteriorSd: Number(posteriorSd.toFixed(6)) }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(samples, -1, false),
        edges: [],
        description: `Drew ${draws} samples from the posterior centered at ${sampleMean.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: meta("samples", { sampleMean: Number(sampleMean.toFixed(6)) }),
    };
    step += 1;

    let running = 0;
    for (let s = 0; s < draws; s += 1) {
        running += deviances[s] ?? 0;
        yield {
            stepNumber: step,
            entities: makeBars(deviances, s, false),
            edges: [],
            description: `Draw ${s + 1}: theta = ${(samples[s] ?? 0).toFixed(4)}, deviance ${(deviances[s] ?? 0).toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: meta("deviance", { activeDraw: s, runningDeviance: Number(running.toFixed(6)) }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars([dBar], -1, false),
        edges: [],
        description: `Average deviance D-bar = ${dBar.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: meta("d-bar"),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars([thetaBar], -1, false),
        edges: [],
        description: `Posterior mean theta-bar = ${thetaBar.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: meta("theta-bar"),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars([dThetaBar], -1, false),
        edges: [],
        description: `Deviance at the posterior mean D(theta-bar) = ${dThetaBar.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: meta("d-theta-bar"),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars([pD], -1, false),
        edges: [],
        description: `Effective parameters pD = D-bar - D(theta-bar) = ${pD.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: meta("p-d"),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars([dic], -1, false),
        edges: [],
        description: `DIC = D-bar + pD = ${dic.toFixed(4)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: meta("dic"),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars([dBar, dThetaBar, pD, dic], -1, true),
        edges: [],
        description: `Done: D-bar ${dBar.toFixed(3)}, D(theta-bar) ${dThetaBar.toFixed(3)}, pD ${pD.toFixed(3)}, DIC ${dic.toFixed(3)}.`,
        codeLineNumber: 8,
        layout: "array",
        meta: meta("done"),
    };
}

/** The DIC module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Adding parameters always improves the likelihood, so a raw fit score would prefer the most complex model. DIC asks how much of that improvement is real: it compares the average deviance across posterior draws with the deviance at the posterior mean. If the posterior is concentrated, the two are close and the penalty is small; if many parameters wander, the average deviance sits well above the deviance at the mean and the penalty grows.",
        invariants: [
            "The deviance is nonnegative for this normal model and decreases as theta approaches the data mean.",
            "The effective parameter count equals the average deviance minus the deviance at the posterior mean.",
            "DIC equals twice the average deviance minus the deviance at the posterior mean.",
        ],
        correctness:
            "For an exponential family with a flat prior, the deviance at the posterior mean plus twice the effective parameters is an unbiased estimate of the expected deviance on a replicate dataset, which is the quantity DIC targets. The identity pD = D-bar - D(theta-bar) holds by definition, so DIC = D-bar + pD = 2 D-bar - D(theta-bar). With a normal posterior the draws concentrate around the sample mean and pD approaches one, the single free parameter of this model.",
        complexityRationale:
            "Each of S draws requires a pass over the n data points to evaluate the deviance, so the total is O(S n). The samples and deviances each need O(S) storage and the data needs O(n).",
        uses: [
            "Choosing among hierarchical Bayesian models",
            "Comparing models where the effective parameter count is unclear",
            "Reporting posterior predictive fit alongside complexity",
        ],
        references: [
            "Spiegelhalter, Best, Carlin and van der Linde, Bayesian Measures of Model Complexity and Fit, JRSS-B, 2002",
            "Gelman, Carlin, Stern, Dunson, Vehtari and Rubin, Bayesian Data Analysis, Chapter 7",
        ],
        workedExample:
            "With ten points centered near 0.26 the posterior standard deviation is 1/sqrt(10), about 0.316. Twelve seeded draws scatter around that center; their average deviance is a little above the deviance at the mean, so pD is close to one and DIC is roughly the average deviance plus one.",
    },
    id: "deviance-information-criterion",
    name: "Deviance Information Criterion",
    category: "statistics-probability",
    complexity: { time: "O(S * n)", space: "O(S + n)" },
    defaultInput: { data: DEFAULT_DATA, draws: 12, seed: 42 },
    visualType: "array",
    run,
    pseudocode: [
        "read the data and the number of posterior draws",
        "draw parameter samples from the posterior with a fixed seed",
        "for each sample compute the deviance D(theta)",
        "average the deviances to get D-bar",
        "compute the posterior mean theta-bar",
        "evaluate the deviance at theta-bar",
        "effective parameters pD = D-bar - D(theta-bar)",
        "DIC = D-bar + pD = 2 D-bar - D(theta-bar)",
        "done: report DIC and the effective parameter count",
    ],
};

export default module;
