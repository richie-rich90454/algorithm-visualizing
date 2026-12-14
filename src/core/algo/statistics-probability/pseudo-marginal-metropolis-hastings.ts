/**
 * pseudo-marginal-metropolis-hastings.ts - Particle Marginal Metropolis-Hastings
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * When a likelihood is intractable but can be estimated without bias, PMMH
 * substitutes the estimate into a Metropolis-Hastings acceptance ratio. The
 * surprising fact is that the chain still targets the exact posterior, because
 * the estimator is unbiased. This demo uses a Gaussian latent variable model,
 * estimates its marginal likelihood with importance sampling, and samples the
 * population mean with a random-walk proposal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * particles * observations)
 *   Space: O(steps) for the recorded trace
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each step is a node at (step, current mean).
 *   - Accepted moves are green, rejected moves are red, and the pending move
 *     is yellow.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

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

/** Log-sum-exp of a list of values. */
function logSumExp(values: number[]): number {
    const max = Math.max(...values);
    if (!Number.isFinite(max)) {
        return -Infinity;
    }
    return max + Math.log(values.reduce((sum, value) => sum + Math.exp(value - max), 0));
}

interface Settings {
    y: number[];
    particles: number;
    tau: number;
    sigma: number;
    priorStd: number;
}

/** Unbiased log marginal likelihood estimate from importance sampling. */
function estimateLogLikelihood(
    mu: number,
    settings: Settings,
    rng: () => number,
): { logEstimate: number; particleMeans: number[]; logWeights: number[] } {
    const { y, particles, tau, sigma } = settings;
    const logWeights: number[] = [];
    const particleMeans: number[] = [];
    for (let k = 0; k < particles; k += 1) {
        let logWeight = 0;
        let mean = 0;
        for (let i = 0; i < y.length; i += 1) {
            const z = mu + tau * normal(rng);
            mean += z;
            const residual = ((y[i] ?? 0) - z) / sigma;
            logWeight += -0.5 * residual * residual - Math.log(sigma);
        }
        logWeights.push(logWeight);
        particleMeans.push(y.length === 0 ? 0 : mean / y.length);
    }
    return { logEstimate: logSumExp(logWeights) - Math.log(particles), particleMeans, logWeights };
}

/** Log prior density of the population mean, up to a constant. */
function logPrior(mu: number, priorStd: number): number {
    return -0.5 * (mu / priorStd) ** 2;
}

/** Number of trace nodes kept in each frame to bound memory. */
const WINDOW = 40;

/** Build the trace nodes for the most recent window of steps. */
function makeNodes(trace: Array<{ mu: number; accepted: boolean }>, active: number): VisualEntity[] {
    const start = Math.max(0, trace.length - WINDOW);
    return trace.slice(start).map((entry, local) => {
        const index = start + local;
        const state: EntityState =
            index === active ? "highlight" : entry.accepted ? "sorted" : "error";
        return {
            id: `trace-${index}`,
            type: "node",
            label: entry.mu.toFixed(3),
            value: entry.mu,
            state,
            x: index,
            y: entry.mu,
            width: 0,
            height: 0,
            metadata: { step: index, mu: entry.mu, accepted: entry.accepted },
        };
    });
}

/** The PMMH generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (
            input as {
                y?: number[];
                steps?: number;
                particles?: number;
                tau?: number;
                sigma?: number;
                priorStd?: number;
                proposalStd?: number;
                seed?: number;
            } | null
        ) ?? {};
    const settings: Settings = {
        y: Array.isArray(task.y) ? [...task.y] : [0.2, -0.1, 0.5],
        particles: typeof task.particles === "number" ? Math.max(1, task.particles) : 20,
        tau: typeof task.tau === "number" ? task.tau : 1,
        sigma: typeof task.sigma === "number" ? task.sigma : 0.5,
        priorStd: typeof task.priorStd === "number" ? task.priorStd : 1,
    };
    const steps = typeof task.steps === "number" ? Math.max(1, task.steps) : 25;
    const proposalStd = typeof task.proposalStd === "number" ? task.proposalStd : 0.5;
    const seed = typeof task.seed === "number" ? task.seed : 17;
    const rng = makeRng(seed);

    let mu = 0;
    let { logEstimate } = estimateLogLikelihood(mu, settings, rng);
    const trace: Array<{ mu: number; accepted: boolean }> = [{ mu, accepted: true }];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeNodes(trace, 0),
        edges: [],
        description: `Initialize mu = 0 with particle log-likelihood ${logEstimate.toFixed(4)}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { mu, logEstimate, particles: settings.particles },
    };
    step += 1;

    let acceptedCount = 0;
    for (let t = 1; t <= steps; t += 1) {
        const proposed = mu + proposalStd * normal(rng);
        yield {
            stepNumber: step,
            entities: makeNodes(trace, trace.length - 1),
            edges: [],
            description: `Step ${t}: proposed mu' = ${proposed.toFixed(4)} from mu = ${mu.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { step: t, mu, proposed },
        };
        step += 1;

        const proposedSample = estimateLogLikelihood(proposed, settings, rng);
        yield {
            stepNumber: step,
            entities: makeNodes(trace, trace.length - 1),
            edges: [],
            description: `Drew ${settings.particles} latent particle sets at mu'.`,
            codeLineNumber: 2,
            layout: "point",
            meta: {
                step: t,
                proposed,
                particles: settings.particles,
                particleMeans: proposedSample.particleMeans,
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeNodes(trace, trace.length - 1),
            edges: [],
            description: `Weighted particles by the observation likelihood.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { step: t, proposed, logWeights: proposedSample.logWeights },
        };
        step += 1;

        const proposedLogEstimate = proposedSample.logEstimate;
        yield {
            stepNumber: step,
            entities: makeNodes(trace, trace.length - 1),
            edges: [],
            description: `Unbiased log-likelihood estimate ${proposedLogEstimate.toFixed(4)} at mu'.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { step: t, proposed, proposedLogEstimate, logEstimate },
        };
        step += 1;

        const logRatio =
            logPrior(proposed, settings.priorStd) -
            logPrior(mu, settings.priorStd) +
            proposedLogEstimate -
            logEstimate;
        const u = rng();
        const accepted = Math.log(u) < logRatio;
        yield {
            stepNumber: step,
            entities: makeNodes(trace, trace.length - 1),
            edges: [],
            description: `Compared log ratio ${logRatio.toFixed(4)} with log uniform ${Math.log(u).toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "point",
            meta: { step: t, proposed, logRatio, u, accepted },
        };
        step += 1;

        if (accepted) {
            mu = proposed;
            logEstimate = proposedLogEstimate;
            acceptedCount += 1;
        }
        trace.push({ mu, accepted });
        yield {
            stepNumber: step,
            entities: makeNodes(trace, trace.length - 1),
            edges: [],
            description: accepted
                ? `Accepted: mu is now ${mu.toFixed(4)}.`
                : `Rejected: mu stays ${mu.toFixed(4)}.`,
            codeLineNumber: 6,
            layout: "point",
            meta: { step: t, mu, logEstimate, accepted },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeNodes(trace, -1),
        edges: [],
        description: `Done: acceptance rate ${(acceptedCount / steps).toFixed(3)}, posterior mean ${(trace.reduce((sum, entry) => sum + entry.mu, 0) / trace.length).toFixed(4)}.`,
        codeLineNumber: 7,
        layout: "point",
        meta: { steps, accepted: acceptedCount, acceptanceRate: acceptedCount / steps, mu },
    };
}

/** The PMMH module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A Metropolis-Hastings chain only needs the target density up to a constant. If you replace the true likelihood with a random but unbiased estimate, the extra randomness acts like an auxiliary variable, and the chain still leaves the true posterior invariant. The catch is that a single unlucky overestimate can freeze the chain for many steps, because the next proposal has to beat it.",
        invariants: [
            "The particle estimate is nonnegative and unbiased for the marginal likelihood.",
            "The acceptance ratio multiplies the prior ratio by the estimated likelihood ratio.",
            "Conditioned on the current estimate, the chain targets the exact posterior.",
        ],
        correctness:
            "Andrieu, Doucet, and Holenstein showed that if the likelihood estimator is unbiased and nonnegative, the augmented chain over the parameter and the particles admits the posterior times the particle weights as its invariant distribution. Marginalizing the auxiliary variables gives the exact posterior, so the acceptance rule used here is valid despite the estimate being noisy.",
        complexityRationale:
            "Each step draws particles times observations latent values and evaluates the same number of likelihood terms, so time is proportional to steps times particles times observations. The trace stores one node per step, which dominates the memory.",
        uses: [
            "Phylogenetic tree inference with intractable likelihoods",
            "State-space models where the likelihood comes from a particle filter",
            "Bayesian inverse problems with expensive simulators",
        ],
        references: [
            "Andrieu, Doucet, and Holenstein, Particle Markov Chain Monte Carlo Methods, JRSS-B 2010",
            "Beaumont, Estimation of Population Growth or Decline in Genetically Monitored Populations, Genetics 2003",
        ],
        workedExample:
            "With three observations and a standard normal prior on mu, the exact marginal likelihood of each mu is a product of normal densities with variance 1.25. The particle estimate averages twenty such products, so it fluctuates around the exact value. Over many steps the accepted values trace the exact posterior, a normal centered near the average observation.",
    },
    id: "pseudo-marginal-metropolis-hastings",
    name: "Pseudo-Marginal Metropolis-Hastings",
    category: "statistics-probability",
    complexity: { time: "O(steps * particles * observations)", space: "O(steps)" },
    defaultInput: {
        y: [0.2, -0.1, 0.5],
        steps: 25,
        particles: 20,
        tau: 1,
        sigma: 0.5,
        priorStd: 1,
        proposalStd: 0.5,
        seed: 17,
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize mu and its particle likelihood estimate",
        "propose mu' from a symmetric Gaussian random walk",
        "draw K latent particles from the prior at mu'",
        "weight each particle by the observation likelihood",
        "average the weights into an unbiased likelihood estimate",
        "compare the acceptance ratio with a uniform draw",
        "set the current parameter and estimate to the accepted or kept values",
        "done: report the acceptance rate and posterior mean of mu",
    ],
};

export default module;
