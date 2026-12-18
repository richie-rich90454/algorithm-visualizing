/**
 * reversible-jump-mcmc.ts - Reversible-Jump MCMC for Model Selection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Reversible-jump MCMC lets a Markov chain move between models that have
 * different numbers of parameters. Here the data y can come from a standard
 * normal with no unknown parameter or from a normal with an unknown mean mu
 * that carries a normal prior. Within a model the chain updates mu with a
 * random walk; between models a birth step adds mu from its prior and a death
 * step removes it. The acceptance ratio includes the Jacobian of the
 * dimension-changing map, which is one for the identity transform used here.
 * The share of time spent in the larger model estimates its posterior
 * probability, which is compared with the exact value.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations) for the chain
 *   Space: O(1) for the chain state and counters
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Two bars show the running posterior probabilities of the small and
 *     large models; the final frame adds the exact value as a third bar.
 *   - Meta records the current model, the current mean, and the acceptance
 *     counts for the within-model and trans-dimensional moves.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface RjInput {
    y?: number;
    tau?: number;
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

/** Standard normal log density. */
function logNormalDensity(x: number, mean: number, sd: number): number {
    const z = (x - mean) / sd;
    return -0.5 * z * z - Math.log(sd) - 0.5 * Math.log(2 * Math.PI);
}

function probabilityBars(model2: number, exact: number | null): VisualEntity[] {
    const entities: VisualEntity[] = [
        {
            id: "bar-model-1",
            type: "bar",
            label: (1 - model2).toFixed(3),
            value: 1 - model2,
            state: "comparing",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { model: 1 },
        },
        {
            id: "bar-model-2",
            type: "bar",
            label: model2.toFixed(3),
            value: model2,
            state: "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { model: 2 },
        },
    ];
    if (exact !== null) {
        entities.push({
            id: "bar-exact",
            type: "bar",
            label: exact.toFixed(3),
            value: exact,
            state: "highlight",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { exact: true },
        });
    }
    return entities;
}

/** The reversible-jump generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RjInput | null) ?? {};
    const y = typeof task.y === "number" && Number.isFinite(task.y) ? task.y : 0.3;
    const tau = typeof task.tau === "number" && task.tau > 0 ? task.tau : 1;
    const iterations = Math.max(
        100,
        Math.min(40000, typeof task.iterations === "number" ? Math.floor(task.iterations) : 8000),
    );
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 11;
    const random = mulberry32(seed);

    // log-sum-exp keeps the exact model probability finite when the density underflows
    const logLikSmall = logNormalDensity(y, 0, 1);
    const logLarge = logNormalDensity(y, 0, Math.sqrt(1 + tau * tau));
    const maxLog = Math.max(logLikSmall, logLarge);
    const exactLarge =
        maxLog === -Infinity
            ? 0.5
            : Math.exp(logLarge - maxLog) /
              (Math.exp(logLikSmall - maxLog) + Math.exp(logLarge - maxLog));

    let model = 1;
    let mean = 0;
    let model2Visits = 0;
    let withinAccepted = 0;
    let withinAttempts = 0;
    let jumpAccepted = 0;
    let jumpAttempts = 0;
    const step = 0.6;
    const checkpoint = Math.max(1, Math.floor(iterations / 6));

    let frameStep = 0;
    yield {
        stepNumber: frameStep,
        entities: probabilityBars(0.5, null),
        edges: [],
        description: `Choose between a normal with fixed mean zero and one with an unknown mean having prior variance ${tau * tau}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { y, tau, iterations, seed, phase: "setup", exactLarge },
    };
    frameStep += 1;

    yield {
        stepNumber: frameStep,
        entities: probabilityBars(0, null),
        edges: [],
        description: "Initialize the chain in the smaller model with no mean parameter.",
        codeLineNumber: 1,
        layout: "array",
        meta: { y, tau, iterations, seed, phase: "initialize", model, mean, exactLarge },
    };
    frameStep += 1;

    let withinProposalShown = false;
    let withinDecisionShown = false;
    let jumpProposalShown = false;
    let jumpDecisionShown = false;

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        if (model === 2) {
            const proposal =
                mean +
                step *
                    (Math.sqrt(-2 * Math.log(Math.max(1e-12, random()))) *
                        Math.cos(2 * Math.PI * random()));
            const logRatio =
                logNormalDensity(proposal, 0, tau) +
                logNormalDensity(y, proposal, 1) -
                (logNormalDensity(mean, 0, tau) + logNormalDensity(y, mean, 1));
            const accepted = Math.log(Math.max(random(), 1e-12)) < logRatio;
            withinAttempts += 1;
            if (!withinProposalShown) {
                yield {
                    stepNumber: frameStep,
                    entities: probabilityBars(model2Visits / Math.max(1, iteration), null),
                    edges: [],
                    description: `Within the large model, propose a random-walk mean of ${proposal.toFixed(4)} from ${mean.toFixed(4)}.`,
                    codeLineNumber: 2,
                    layout: "array",
                    meta: {
                        y,
                        tau,
                        iterations,
                        seed,
                        phase: "within-proposal",
                        model,
                        mean,
                        proposal,
                        exactLarge,
                    },
                };
                frameStep += 1;
                withinProposalShown = true;
            }
            if (accepted) {
                mean = proposal;
                withinAccepted += 1;
            }
            if (!withinDecisionShown) {
                yield {
                    stepNumber: frameStep,
                    entities: probabilityBars(model2Visits / Math.max(1, iteration), null),
                    edges: [],
                    description: accepted
                        ? "The prior times likelihood ratio favors the proposal, so the chain accepts the new mean."
                        : "The proposal lowers the posterior density, so the chain keeps the old mean.",
                    codeLineNumber: 3,
                    layout: "array",
                    meta: {
                        y,
                        tau,
                        iterations,
                        seed,
                        phase: "within-decision",
                        model,
                        mean,
                        accepted,
                        exactLarge,
                    },
                };
                frameStep += 1;
                withinDecisionShown = true;
            }
        }

        jumpAttempts += 1;
        if (model === 1) {
            const proposal =
                tau *
                (Math.sqrt(-2 * Math.log(Math.max(1e-12, random()))) *
                    Math.cos(2 * Math.PI * random()));
            const logRatio = logNormalDensity(y, proposal, 1) - logLikSmall;
            const accepted = Math.log(Math.max(random(), 1e-12)) < logRatio;
            if (!jumpProposalShown) {
                yield {
                    stepNumber: frameStep,
                    entities: probabilityBars(model2Visits / Math.max(1, iteration), null),
                    edges: [],
                    description: `Birth move: propose a mean of ${proposal.toFixed(4)} drawn from its prior.`,
                    codeLineNumber: 4,
                    layout: "array",
                    meta: {
                        y,
                        tau,
                        iterations,
                        seed,
                        phase: "birth-proposal",
                        model,
                        mean,
                        proposal,
                        exactLarge,
                    },
                };
                frameStep += 1;
                jumpProposalShown = true;
            }
            if (accepted) {
                model = 2;
                mean = proposal;
                jumpAccepted += 1;
            }
            if (!jumpDecisionShown) {
                yield {
                    stepNumber: frameStep,
                    entities: probabilityBars(model2Visits / Math.max(1, iteration), null),
                    edges: [],
                    description: accepted
                        ? "The likelihood ratio clears the threshold, so the chain jumps into the large model."
                        : "The likelihood ratio is too small, so the chain stays in the small model.",
                    codeLineNumber: 5,
                    layout: "array",
                    meta: {
                        y,
                        tau,
                        iterations,
                        seed,
                        phase: "birth-decision",
                        model,
                        mean,
                        accepted,
                        exactLarge,
                    },
                };
                frameStep += 1;
                jumpDecisionShown = true;
            }
        } else {
            const logRatio = logLikSmall - logNormalDensity(y, mean, 1);
            const accepted = Math.log(Math.max(random(), 1e-12)) < logRatio;
            if (!jumpProposalShown) {
                yield {
                    stepNumber: frameStep,
                    entities: probabilityBars(model2Visits / Math.max(1, iteration), null),
                    edges: [],
                    description:
                        "Death move: propose to delete the mean parameter and return to the small model.",
                    codeLineNumber: 4,
                    layout: "array",
                    meta: {
                        y,
                        tau,
                        iterations,
                        seed,
                        phase: "death-proposal",
                        model,
                        mean,
                        exactLarge,
                    },
                };
                frameStep += 1;
                jumpProposalShown = true;
            }
            if (accepted) {
                model = 1;
                mean = 0;
                jumpAccepted += 1;
            }
            if (!jumpDecisionShown) {
                yield {
                    stepNumber: frameStep,
                    entities: probabilityBars(model2Visits / Math.max(1, iteration), null),
                    edges: [],
                    description: accepted
                        ? "The small model explains the data well enough, so the mean is deleted."
                        : "The large model fits better, so the mean is kept.",
                    codeLineNumber: 5,
                    layout: "array",
                    meta: {
                        y,
                        tau,
                        iterations,
                        seed,
                        phase: "death-decision",
                        model,
                        mean,
                        accepted,
                        exactLarge,
                    },
                };
                frameStep += 1;
                jumpDecisionShown = true;
            }
        }

        if (model === 2) {
            model2Visits += 1;
        }
        if ((iteration + 1) % checkpoint === 0) {
            yield {
                stepNumber: frameStep,
                entities: probabilityBars(model2Visits / (iteration + 1), null),
                edges: [],
                description: `After ${iteration + 1} iterations the large model has held the chain ${((model2Visits / (iteration + 1)) * 100).toFixed(1)} percent of the time.`,
                codeLineNumber: 6,
                layout: "array",
                meta: {
                    y,
                    tau,
                    iterations,
                    seed,
                    phase: "tally",
                    model,
                    mean,
                    model2Visits,
                    withinAccepted,
                    withinAttempts,
                    jumpAccepted,
                    jumpAttempts,
                    exactLarge,
                },
            };
            frameStep += 1;
        }
    }

    if (!withinProposalShown || !withinDecisionShown) {
        const proposal =
            mean +
            step *
                (Math.sqrt(-2 * Math.log(Math.max(1e-12, random()))) *
                    Math.cos(2 * Math.PI * random()));
        const logRatio =
            logNormalDensity(proposal, 0, tau) +
            logNormalDensity(y, proposal, 1) -
            (logNormalDensity(mean, 0, tau) + logNormalDensity(y, mean, 1));
        const accepted = Math.log(Math.max(random(), 1e-12)) < logRatio;
        yield {
            stepNumber: frameStep,
            entities: probabilityBars(model2Visits / iterations, null),
            edges: [],
            description: `Within-model move at the final state: propose a mean of ${proposal.toFixed(4)} from ${mean.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: {
                y,
                tau,
                iterations,
                seed,
                phase: "within-proposal",
                model,
                mean,
                proposal,
                exactLarge,
            },
        };
        frameStep += 1;
        yield {
            stepNumber: frameStep,
            entities: probabilityBars(model2Visits / iterations, null),
            edges: [],
            description: accepted
                ? "The prior times likelihood ratio favors the proposal, so it would be accepted."
                : "The proposal lowers the posterior density, so it would be rejected.",
            codeLineNumber: 3,
            layout: "array",
            meta: {
                y,
                tau,
                iterations,
                seed,
                phase: "within-decision",
                model,
                mean,
                accepted,
                exactLarge,
            },
        };
        frameStep += 1;
    }

    const estimate = model2Visits / iterations;
    yield {
        stepNumber: frameStep,
        entities: probabilityBars(estimate, exactLarge),
        edges: [],
        description: `Done: the chain estimates the large-model probability at ${estimate.toFixed(3)} against the exact ${exactLarge.toFixed(3)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: {
            y,
            tau,
            iterations,
            seed,
            phase: "done",
            estimate,
            exactLarge,
            withinAccepted,
            withinAttempts,
            jumpAccepted,
            jumpAttempts,
        },
    };
}

/** The reversible-jump module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Model choice is a move through a space where some states carry extra parameters. A birth step invents a parameter from its prior, a death step deletes one, and ordinary updates tune the parameter while it exists. If every move is reversible and the acceptance ratio accounts for the dimension change, the chain visits each model in proportion to its posterior probability, so counting visits answers the model question.",
        invariants: [
            "Every trans-dimensional move has a reverse move with the matching proposal density.",
            "The acceptance ratio contains the Jacobian of the dimension-changing transformation.",
            "The chain state always pairs a model index with a parameter vector of the right length.",
        ],
        correctness:
            "Green's reversible-jump recipe preserves detailed balance across models by treating the move as a diffeomorphism between (model, parameter, auxiliary variable) spaces. For the identity map used here the Jacobian is one. Birth proposes the new mean from its prior, so the prior density cancels the proposal density and the acceptance ratio reduces to the likelihood ratio times the prior model odds. Death is the reverse move with the reciprocal ratio. Because detailed balance holds for the joint target, the visit frequencies converge to the posterior model probabilities, which the final frame compares with the exact marginal-likelihood ratio.",
        complexityRationale:
            "Each iteration performs a constant number of density evaluations and at most one proposal in each move type, so t iterations cost O(t) time. The state is a model index, one mean, and a few counters, so space is O(1) apart from the emitted frames.",
        uses: [
            "Selecting the number of components in a mixture model",
            "Choosing between nested regression models",
            "Variable selection where each subset is a different dimension",
        ],
        references: [
            "Green, Reversible Jump Markov Chain Monte Carlo Computation and Bayesian Model Determination, Biometrika, 1995",
            "Brooks, Giudici, and Roberts, Handbook of Markov Chain Monte Carlo, Chapter 3",
            "Gelman, Carlin, Stern, and Rubin, Bayesian Data Analysis, 3rd edition",
        ],
        workedExample:
            "With y = 0.3 and tau = 1 the small model has marginal likelihood phi(0.3) = 0.381 and the large model has N(0.3 | 0, 2) = 0.186. Their normalized ratio gives a large-model posterior of 0.328, and an 8000-iteration chain lands near that value.",
    },
    id: "reversible-jump-mcmc",
    name: "Reversible-Jump MCMC",
    category: "statistics-probability",
    complexity: { time: "O(t)", space: "O(1)" },
    defaultInput: { y: 0.3, tau: 1, iterations: 8000, seed: 11 },
    visualType: "array",
    run,
    pseudocode: [
        "read the data y, the prior variance, and the iteration budget",
        "initialize the chain in the small model with no mean",
        "within the large model, propose a random-walk mean",
        "accept the mean by the prior times likelihood ratio",
        "between models, propose a birth or a death of the mean",
        "accept the jump using the Jacobian-corrected ratio",
        "tally how often each model holds the chain",
        "done: report the estimated and exact model probabilities",
    ],
};

export default module;
