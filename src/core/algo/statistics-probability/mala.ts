/**
 * mala.ts - Metropolis-Adjusted Langevin Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * MALA proposes a move by following the gradient of the log target for half a
 * step and then adding Gaussian noise, which is the Euler step of the
 * Langevin diffusion. Because the discretization is biased, the proposal is
 * corrected with a Metropolis-Hastings accept step, so the chain has the exact
 * target as its stationary distribution. This module runs the chain on a
 * standard normal target and draws the trace of states.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations) for one gradient and accept test per step
 *   Space: O(iterations) for the recorded trace
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Each recorded state is a node, placed by value and by step index.
 *   - The current proposal is drawn as a comparison node.
 *   - Meta carries the gradient, the ratio, and the acceptance decision.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface MalaInput {
    start?: number;
    stepSize?: number;
    iterations?: number;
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

/** Standard normal log density, up to a constant that cancels in the ratio. */
function logTarget(x: number): number {
    return -0.5 * x * x;
}

/** Log of the Gaussian proposal density, ignoring the shared normalizer. */
function logProposal(to: number, mean: number, stepSize: number): number {
    const d = to - mean;
    return -(d * d) / (2 * stepSize * stepSize);
}

function makeEntities(
    chain: number[],
    proposal: number | null,
): {
    entities: VisualEntity[];
    edges: VisualEdge[];
} {
    const entities: VisualEntity[] = chain.map((value, index) => ({
        id: `state-${index}`,
        type: "node" as const,
        label: value.toFixed(3),
        value,
        state: (index === chain.length - 1 ? "active" : "visited") as EntityState,
        x: value * 30,
        y: index * 4,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
    if (proposal !== null) {
        entities.push({
            id: "proposal",
            type: "node",
            label: proposal.toFixed(3),
            value: proposal,
            state: "comparing",
            x: proposal * 30,
            y: chain.length * 4,
            width: 0,
            height: 0,
            metadata: { index: chain.length, proposal: true },
        });
    }
    const edges: VisualEdge[] = [];
    for (let i = 1; i < chain.length; i += 1) {
        edges.push({
            id: `edge-${i}`,
            sourceId: `state-${i - 1}`,
            targetId: `state-${i}`,
            label: "",
            state: "path",
            directed: true,
        });
    }
    if (proposal !== null && chain.length > 0) {
        edges.push({
            id: "edge-proposal",
            sourceId: `state-${chain.length - 1}`,
            targetId: "proposal",
            label: "?",
            state: "comparing",
            directed: true,
        });
    }
    return { entities, edges };
}

/** The MALA chain generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MalaInput | null) ?? {};
    const start = typeof task.start === "number" ? task.start : 2;
    const stepSize = typeof task.stepSize === "number" ? Math.max(1e-3, task.stepSize) : 0.7;
    const iterations = Math.max(
        1,
        Math.min(400, Math.floor(typeof task.iterations === "number" ? task.iterations : 14)),
    );
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 11;
    const random = mulberry32(seed);

    const chain: number[] = [start];
    let x = start;
    let accepted = 0;
    let step = 0;

    {
        const view = makeEntities(chain, null);
        yield {
            stepNumber: step,
            entities: view.entities,
            edges: view.edges,
            description: `MALA on a standard normal target from x = ${start}, step size ${stepSize}, ${iterations} iterations, seed ${seed}.`,
            codeLineNumber: 0,
            layout: "point",
            meta: { x, eps: stepSize, iteration: 0, accepted },
        };
        step += 1;
    }

    for (let t = 0; t < iterations; t += 1) {
        const grad = -x;
        {
            const view = makeEntities(chain, null);
            yield {
                stepNumber: step,
                entities: view.entities,
                edges: view.edges,
                description: `Iteration ${t + 1}: gradient of the log target at x = ${x.toFixed(4)} is ${grad.toFixed(4)}.`,
                codeLineNumber: 1,
                layout: "point",
                meta: { x, eps: stepSize, grad, iteration: t + 1, accepted },
            };
            step += 1;
        }

        const mean = x + (stepSize * stepSize * grad) / 2;
        const z = Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
        const proposal = mean + stepSize * z;
        {
            const view = makeEntities(chain, proposal);
            yield {
                stepNumber: step,
                entities: view.entities,
                edges: view.edges,
                description: `Proposal mean ${mean.toFixed(4)} plus ${stepSize} times noise gives ${proposal.toFixed(4)}.`,
                codeLineNumber: 2,
                layout: "point",
                meta: { x, eps: stepSize, grad, mean, proposal, iteration: t + 1, accepted },
            };
            step += 1;
        }

        const reverseMean = proposal + (stepSize * stepSize * -proposal) / 2;
        const logRatio =
            logTarget(proposal) -
            logTarget(x) +
            logProposal(x, reverseMean, stepSize) -
            logProposal(proposal, mean, stepSize);
        const acceptProb = Math.min(1, Math.exp(logRatio));
        {
            const view = makeEntities(chain, proposal);
            yield {
                stepNumber: step,
                entities: view.entities,
                edges: view.edges,
                description: `Acceptance ratio exp(${logRatio.toFixed(4)}) gives probability ${acceptProb.toFixed(4)}.`,
                codeLineNumber: 2,
                layout: "point",
                meta: {
                    x,
                    eps: stepSize,
                    proposal,
                    logRatio,
                    acceptProb,
                    iteration: t + 1,
                    accepted,
                },
            };
            step += 1;
        }

        const u = random();
        const move = u < acceptProb;
        if (move) {
            x = proposal;
            accepted += 1;
        }
        {
            const view = makeEntities(chain, proposal);
            yield {
                stepNumber: step,
                entities: view.entities,
                edges: view.edges,
                description: `Uniform ${u.toFixed(4)} is ${move ? "below" : "above"} ${acceptProb.toFixed(4)}, so ${move ? "accept" : "reject"}.`,
                codeLineNumber: 3,
                layout: "point",
                meta: {
                    x: move ? proposal : x,
                    eps: stepSize,
                    proposal,
                    acceptProb,
                    u,
                    moved: move,
                    iteration: t + 1,
                    accepted,
                },
            };
            step += 1;
        }

        chain.push(x);
        {
            const view = makeEntities(chain, null);
            yield {
                stepNumber: step,
                entities: view.entities,
                edges: view.edges,
                description: `Record x = ${x.toFixed(4)} and continue; ${accepted} of ${t + 1} accepted.`,
                codeLineNumber: 4,
                layout: "point",
                meta: { x, eps: stepSize, iteration: t + 1, accepted, stateAfter: x },
            };
            step += 1;
        }
    }

    const values = chain.slice(1);
    const mean = values.reduce((s, v) => s + v, 0) / Math.max(1, values.length);
    const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(1, values.length);
    yield {
        stepNumber: step,
        entities: makeEntities(chain, null).entities,
        edges: makeEntities(chain, null).edges,
        description: `Done: sample mean ${mean.toFixed(4)}, variance ${variance.toFixed(4)}, acceptance rate ${(accepted / iterations).toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { x, eps: stepSize, iterations, accepted, mean, variance, done: true },
    };
}

/** The MALA module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Langevin dynamics says that if you drift along the gradient of a log density and shake a little, you eventually visit points in proportion to their density. A computer can only take discrete steps, and those steps distort the distribution. MALA repairs the distortion by treating the drifted step as a proposal and accepting or rejecting it with the Metropolis rule, which restores the exact target.",
        invariants: [
            "The chain state changes only when the accept test succeeds.",
            "The proposal uses the gradient at the current state, and the reverse density uses the gradient at the proposed state.",
            "The acceptance probability is the minimum of one and the density ratio times the proposal ratio.",
        ],
        correctness:
            "The Metropolis-Hastings accept probability is the ratio of the target density times the reverse proposal density to the current density times the forward proposal density. With that factor the transition kernel satisfies detailed balance with respect to the target, so the target is stationary regardless of the step size. The Langevin drift makes the proposal favor high-density regions, which raises the acceptance rate compared with a symmetric random walk of the same scale.",
        complexityRationale:
            "Each iteration evaluates two gradients, two proposal densities, and one uniform draw, all constant cost, so the total is O(iterations). The trace stores one number per iteration, giving O(iterations) space.",
        uses: [
            "Sampling posterior distributions in Bayesian inference",
            "A building block for Hamiltonian Monte Carlo and adaptive MCMC",
            "Diffusion-model sampling, where the Langevin step is the underlying idea",
        ],
        references: [
            "Roberts and Tweedie, Exponential convergence of Langevin distributions and their discrete approximations, Bernoulli 1996",
            "Roberts and Rosenthal, Optimal scaling of various Metropolis-Hastings algorithms, Statistical Science 2001",
            "Brooks, Gelman, Jones, and Meng, Handbook of Markov Chain Monte Carlo, 2011",
        ],
        workedExample:
            "From x = 2 with step 0.7 the gradient is -2, so the proposal mean is 2 - 0.49 = 1.51. A noise draw of -0.3 gives a proposal of about 1.30. The reverse mean at 1.30 is 1.30 - 0.49 * 1.30 ≈ 0.66, and the density ratio plus proposal correction decides whether the chain moves there or stays at 2.",
    },
    id: "mala",
    name: "Metropolis-Adjusted Langevin Algorithm",
    category: "statistics-probability",
    complexity: { time: "O(iterations)", space: "O(iterations)" },
    defaultInput: { start: 2, stepSize: 0.7, iterations: 14, seed: 11 },
    visualType: "point",
    run,
    pseudocode: [
        "choose a step size and a starting point",
        "compute the gradient of the log target at the current point",
        "compute the Metropolis-Hastings acceptance ratio",
        "accept if a uniform draw is below the ratio, otherwise keep the old state",
        "record the state and repeat for the requested iterations",
        "done: report the sample mean, variance, and acceptance rate",
    ],
};

export default module;
