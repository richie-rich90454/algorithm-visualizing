/**
 * adaptive-metropolis.ts - Adaptive Metropolis MCMC
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The adaptive Metropolis algorithm is a random-walk Metropolis sampler whose
 * proposal covariance learns from the chain it is producing. Proposals are
 * drawn from a multivariate normal centered on the current state, and every
 * few steps the proposal covariance is replaced by a scaled version of the
 * empirical covariance of all samples so far. A well-scaled random walk mixes
 * far better than a fixed guess, while the Metropolis accept step keeps the
 * invariant distribution exact.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S * d^2) for S steps in d dimensions, including covariance updates
 *   Space: O(S * d) to keep the chain and O(d^2) for the covariance
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Recent chain states are nodes; the current state is active.
 *   - The proposal is drawn next to the current state and turns green when
 *     accepted or red when rejected.
 *   - The frame metadata tracks the acceptance rate and running mean.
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

/** Standard normal sample by the Box-Muller transform. */
function gaussian(rng: () => number): number {
    const u1 = Math.max(1e-12, rng());
    const u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/** Lower-triangular Cholesky factor of a 2x2 covariance matrix. */
function cholesky(c00: number, c01: number, c11: number): [number, number, number] {
    const l00 = Math.sqrt(Math.max(1e-12, c00));
    const l10 = c01 / l00;
    const l11 = Math.sqrt(Math.max(1e-12, c11 - l10 * l10));
    return [l00, l10, l11];
}

function makeEntities(
    samples: Array<[number, number]>,
    current: [number, number],
    proposal: [number, number] | null,
    proposalState: EntityState,
): VisualEntity[] {
    const entities: VisualEntity[] = samples.map(([x, y], index) => ({
        id: `sample-${index}`,
        type: "node" as const,
        label: `${index}`,
        value: [x, y],
        state: "visited" as EntityState,
        x,
        y,
        width: 0,
        height: 0,
        metadata: { index },
    }));
    entities.push({
        id: "current",
        type: "node",
        label: "x",
        value: current,
        state: "active",
        x: current[0],
        y: current[1],
        width: 0,
        height: 0,
        metadata: { current: true },
    });
    if (proposal) {
        entities.push({
            id: "proposal",
            type: "node",
            label: "x'",
            value: proposal,
            state: proposalState,
            x: proposal[0],
            y: proposal[1],
            width: 0,
            height: 0,
            metadata: { proposal: true },
        });
    }
    return entities;
}

/** The adaptive Metropolis generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            targetMean?: [number, number];
            targetCov?: [[number, number], [number, number]];
            steps?: number;
            seed?: number;
            adaptStart?: number;
            adaptEvery?: number;
        } | null) ?? {};
    const mean = task.targetMean ?? [0, 0];
    const cov = task.targetCov ?? [
        [1, 0.3],
        [0.3, 1],
    ];
    const steps =
        typeof task.steps === "number" && task.steps >= 10
            ? Math.min(1000, Math.floor(task.steps))
            : 240;
    const rng = makeRng(typeof task.seed === "number" ? Math.floor(task.seed) : 7);
    const adaptStart =
        typeof task.adaptStart === "number" ? Math.max(2, Math.floor(task.adaptStart)) : 20;
    const adaptEvery =
        typeof task.adaptEvery === "number" ? Math.max(1, Math.floor(task.adaptEvery)) : 10;

    const det = cov[0][0] * cov[1][1] - cov[0][1] * cov[1][0];
    const inv: [[number, number], [number, number]] = [
        [cov[1][1] / det, -cov[0][1] / det],
        [-cov[1][0] / det, cov[0][0] / det],
    ];
    const logTarget = (x: number, y: number): number => {
        const dx = x - mean[0];
        const dy = y - mean[1];
        return (
            -0.5 * (dx * (inv[0][0] * dx + inv[0][1] * dy) + dy * (inv[1][0] * dx + inv[1][1] * dy))
        );
    };

    let current: [number, number] = [0, 0];
    let currentLog = logTarget(current[0], current[1]);
    let c00 = 1;
    let c01 = 0;
    let c11 = 1;
    const chain: Array<[number, number]> = [current];
    let accepted = 0;
    let runningMean: [number, number] = [current[0], current[1]];
    const window: Array<[number, number]> = [current];

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeEntities(window, current, null, "idle"),
        edges: [],
        description: `Target mean (${mean[0]}, ${mean[1]}) with covariance [[${cov[0][0]}, ${cov[0][1]}], [${cov[1][0]}, ${cov[1][1]}]]; ${steps} steps, seed ${task.seed ?? 7}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { step: 0, current, acceptanceRate: 0, runningMean, covariance: [c00, c01, c11] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeEntities(window, current, null, "idle"),
        edges: [],
        description: "Start the chain at the origin with an identity proposal covariance.",
        codeLineNumber: 1,
        layout: "point",
        meta: { step: 0, current, acceptanceRate: 0, runningMean, covariance: [c00, c01, c11] },
    };
    step += 1;

    for (let t = 1; t <= steps; t += 1) {
        if (t === 1) {
            yield {
                stepNumber: step,
                entities: makeEntities(window, current, null, "idle"),
                edges: [],
                description: "Begin the random-walk loop.",
                codeLineNumber: 2,
                layout: "point",
                meta: {
                    step: 0,
                    current,
                    acceptanceRate: 0,
                    runningMean,
                    covariance: [c00, c01, c11],
                },
            };
            step += 1;
        }

        const z: [number, number] = [gaussian(rng), gaussian(rng)];
        yield {
            stepNumber: step,
            entities: makeEntities(window, current, null, "idle"),
            edges: [],
            description: `Draw a standard normal vector z = (${z[0].toFixed(3)}, ${z[1].toFixed(3)}).`,
            codeLineNumber: 3,
            layout: "point",
            meta: {
                step: t,
                z,
                current,
                acceptanceRate: accepted / (t - 1 || 1),
                runningMean,
                covariance: [c00, c01, c11],
            },
        };
        step += 1;

        const [l00, l10, l11] = cholesky(c00, c01, c11);
        const proposal: [number, number] = [
            current[0] + l00 * z[0],
            current[1] + l10 * z[0] + l11 * z[1],
        ];
        yield {
            stepNumber: step,
            entities: makeEntities(window, current, proposal, "comparing"),
            edges: [],
            description: `Propose x' = (${proposal[0].toFixed(3)}, ${proposal[1].toFixed(3)}) using the Cholesky factor of the covariance.`,
            codeLineNumber: 4,
            layout: "point",
            meta: {
                step: t,
                proposal,
                current,
                acceptanceRate: accepted / (t - 1 || 1),
                runningMean,
                covariance: [c00, c01, c11],
            },
        };
        step += 1;

        const proposalLog = logTarget(proposal[0], proposal[1]);
        const ratio = Math.exp(Math.min(0, proposalLog - currentLog));
        const u = rng();
        const accept = u < ratio;
        if (accept) {
            current = proposal;
            currentLog = proposalLog;
            accepted += 1;
            chain.push(current);
            window.push(current);
            if (window.length > 30) window.shift();
        }
        runningMean = [
            runningMean[0] + (current[0] - runningMean[0]) / (t + 1),
            runningMean[1] + (current[1] - runningMean[1]) / (t + 1),
        ];
        yield {
            stepNumber: step,
            entities: makeEntities(window, current, proposal, accept ? "sorted" : "error"),
            edges: [],
            description: accept
                ? `Accept: density ratio ${ratio.toFixed(4)} exceeds the uniform draw ${u.toFixed(4)}.`
                : `Reject: density ratio ${ratio.toFixed(4)} is below the uniform draw ${u.toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "point",
            meta: {
                step: t,
                proposal,
                accepted: accept,
                acceptanceRate: accepted / t,
                runningMean,
                current,
                covariance: [c00, c01, c11],
            },
        };
        step += 1;

        if (t >= adaptStart && t % adaptEvery === 0) {
            let mx = 0;
            let my = 0;
            for (const [x, y] of chain) {
                mx += x;
                my += y;
            }
            mx /= chain.length;
            my /= chain.length;
            let s00 = 0;
            let s01 = 0;
            let s11 = 0;
            for (const [x, y] of chain) {
                s00 += (x - mx) ** 2;
                s01 += (x - mx) * (y - my);
                s11 += (y - my) ** 2;
            }
            const denominator = Math.max(1, chain.length - 1);
            const scale = 2.88;
            c00 = scale * (s00 / denominator) + scale * 1e-6;
            c01 = scale * (s01 / denominator);
            c11 = scale * (s11 / denominator) + scale * 1e-6;
            yield {
                stepNumber: step,
                entities: makeEntities(window, current, null, "idle"),
                edges: [],
                description: `Adapt: proposal covariance now [[${c00.toFixed(3)}, ${c01.toFixed(3)}], [${c01.toFixed(3)}, ${c11.toFixed(3)}]] from ${chain.length} samples.`,
                codeLineNumber: 6,
                layout: "point",
                meta: {
                    step: t,
                    acceptanceRate: accepted / t,
                    runningMean,
                    current,
                    covariance: [c00, c01, c11],
                },
            };
            step += 1;
        }

        yield {
            stepNumber: step,
            entities: makeEntities(window, current, null, "idle"),
            edges: [],
            description: `Record sample ${t} at (${current[0].toFixed(3)}, ${current[1].toFixed(3)}); running mean (${runningMean[0].toFixed(3)}, ${runningMean[1].toFixed(3)}).`,
            codeLineNumber: 5,
            layout: "point",
            meta: {
                step: t,
                acceptanceRate: accepted / t,
                runningMean,
                current,
                covariance: [c00, c01, c11],
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeEntities(window, current, null, "idle"),
        edges: [],
        description: `Done: acceptance rate ${(accepted / steps).toFixed(3)}, empirical mean (${runningMean[0].toFixed(3)}, ${runningMean[1].toFixed(3)}).`,
        codeLineNumber: 7,
        layout: "point",
        meta: {
            step: steps,
            acceptanceRate: accepted / steps,
            runningMean,
            current,
            covariance: [c00, c01, c11],
            final: true,
        },
    };
}

/** The adaptive Metropolis module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A random-walk sampler is only as good as its proposal: too small and it crawls, too large and almost everything is rejected. Adaptive Metropolis watches the samples it has already produced, estimates their covariance, and uses a scaled copy as the next proposal. The chain effectively tunes its own step size and direction as it explores.",
        invariants: [
            "The proposal is symmetric, so the accept ratio is just the target density ratio.",
            "The proposal covariance is always positive definite because of the added diagonal regularization.",
            "The adaptation uses only past samples, never the future, which preserves ergodicity under the diminishing-adaptation conditions.",
        ],
        correctness:
            "For a symmetric proposal the Metropolis acceptance probability min(1, pi(x')/pi(x)) leaves the target invariant. Adaptation changes the proposal using past states only, so conditional on the past the kernel still satisfies detailed balance; the standard adaptive MCMC conditions make the chain ergodic with the same invariant law.",
        complexityRationale:
            "Every step evaluates one proposal and one density ratio, each O(d^2) in d dimensions for the quadratic form and Cholesky factor. The covariance adaptation scans the chain, but only every few steps, so the total is O(S * d^2). Keeping the chain costs O(S * d).",
        uses: [
            "Bayesian posterior sampling when a good proposal scale is unknown",
            "Hierarchical models where posterior correlations are hard to guess",
            "Any Metropolis-Hastings sampler that needs automatic tuning",
        ],
        references: [
            "Haario, Saksman, and Tamminen, An Adaptive Metropolis Algorithm, 2001",
            "Roberts and Rosenthal, Examples of Adaptive MCMC, 2009",
        ],
        workedExample:
            "For a bivariate normal target with unit variances and correlation 0.3, a fixed identity proposal accepts about half the moves but explores slowly. After a few hundred samples the empirical covariance approaches the target covariance, the proposal scale becomes 2.88 times it, and the acceptance rate settles near 0.3.",
    },
    id: "adaptive-metropolis",
    name: "Adaptive Metropolis",
    category: "statistics-probability",
    complexity: { time: "O(S * d^2)", space: "O(S * d)" },
    defaultInput: {
        targetMean: [0, 0],
        targetCov: [
            [1, 0.3],
            [0.3, 1],
        ],
        steps: 240,
        seed: 7,
        adaptStart: 20,
        adaptEvery: 10,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the target mean and covariance, step count, and seed",
        "start the chain at x0 with an identity proposal covariance",
        "for each step t",
        "  draw a standard normal vector z from the seeded generator",
        "  propose x' = x + L z with L the Cholesky factor of the covariance",
        "  accept x' with probability min(1, pi(x') / pi(x)), append it, and update the running mean",
        "  every few steps, adapt the covariance from the chain's empirical covariance",
        "report the chain, acceptance rate, and empirical covariance",
    ],
};

export default module;
