/**
 * sequential-probability-ratio-test.ts - Wald's Sequential Probability Ratio Test
 *
 * Two simple hypotheses about a Bernoulli rate are compared as observations
 * arrive. After each one the cumulative log-likelihood ratio is updated and
 * checked against two horizontal boundaries: cross the upper one and the test
 * accepts H1, cross the lower one and it accepts H0, otherwise it keeps
 * sampling. The boundaries are chosen so the error rates are at most alpha and
 * beta, and the test usually stops long before a fixed-size design would.
 *
 * Time:  O(k) for k observations until stopping
 * Space: O(k) for the recorded trajectory
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SprtInput {
    observations?: number[];
    p0?: number;
    p1?: number;
    alpha?: number;
    beta?: number;
}

function clampProbability(value: unknown, fallback: number): number {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(0.999, Math.max(0.001, parsed));
}

function makeNodes(
    trajectory: number[],
    logA: number,
    logB: number,
    decided: boolean,
): VisualEntity[] {
    const nodes: VisualEntity[] = [
        {
            id: "boundary-a",
            type: "node" as const,
            label: `accept H1 at ${logA.toFixed(3)}`,
            value: logA,
            state: "error" as EntityState,
            x: 0,
            y: logA,
            width: 0,
            height: 0,
            metadata: { boundary: "A" },
        },
        {
            id: "boundary-b",
            type: "node" as const,
            label: `accept H0 at ${logB.toFixed(3)}`,
            value: logB,
            state: "visited" as EntityState,
            x: 0,
            y: logB,
            width: 0,
            height: 0,
            metadata: { boundary: "B" },
        },
    ];
    trajectory.forEach((value, index) => {
        let state: EntityState = "highlight";
        if (decided && index === trajectory.length - 1) state = "sorted";
        else if (value > 0) state = "path";
        nodes.push({
            id: `obs-${index}`,
            type: "node" as const,
            label: value.toFixed(3),
            value,
            state,
            x: index,
            y: value,
            width: 0,
            height: 0,
            metadata: { index, value },
        });
    });
    return nodes;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SprtInput | null) ?? {};
    const observations =
        Array.isArray(task.observations) && task.observations.length > 0
            ? task.observations.map((value) => (Number(value) > 0.5 ? 1 : 0))
            : [
                  1, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 0,
                  1, 1, 1,
              ];
    const p0 = clampProbability(task.p0, 0.5);
    let p1 = clampProbability(task.p1, 0.8);
    if (p1 === p0) p1 = p0 >= 0.5 ? p0 - 0.2 : p0 + 0.2;
    const alpha = Math.min(0.5, Math.max(0.001, Number(task.alpha ?? 0.05) || 0.05));
    const beta = Math.min(0.5, Math.max(0.001, Number(task.beta ?? 0.1) || 0.1));

    const logA = Math.log((1 - beta) / alpha);
    const logB = Math.log(beta / (1 - alpha));
    const incSuccess = Math.log(p1 / p0);
    const incFailure = Math.log((1 - p1) / (1 - p0));

    const increments: number[] = [];
    const trajectory: number[] = [0];
    let ratio = 0;
    let decision = "continue";
    let steps = 0;
    for (const observation of observations) {
        const increment = observation === 1 ? incSuccess : incFailure;
        ratio += increment;
        increments.push(increment);
        trajectory.push(ratio);
        steps += 1;
        if (ratio >= logA) {
            decision = "accept H1";
            break;
        }
        if (ratio <= logB) {
            decision = "accept H0";
            break;
        }
    }

    const meanIncrement1 = p1 * incSuccess + (1 - p1) * incFailure;
    const meanIncrement0 = p0 * incSuccess + (1 - p0) * incFailure;
    const expectedN1 =
        meanIncrement1 === 0 ? 0 : (beta * logB + (1 - beta) * logA) / meanIncrement1;
    const expectedN0 =
        meanIncrement0 === 0 ? 0 : ((1 - alpha) * logB + alpha * logA) / meanIncrement0;

    const base = {
        p0,
        p1,
        alpha,
        beta,
        logA,
        logB,
        incSuccess,
        incFailure,
        meanIncrement0,
        meanIncrement1,
        expectedN0,
        expectedN1,
        observations: observations.slice(),
    };

    yield {
        stepNumber: 0,
        entities: makeNodes([0], logA, logB, false),
        edges: [],
        description: `Read ${observations.length} observation(s) with hypothesized rates ${p0} and ${p1}, error limits ${alpha} and ${beta}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: {
            ...base,
            phase: "setup",
            decision: "running",
            steps: 0,
            trajectory: [0],
            increments: [],
        },
    };
    yield {
        stepNumber: 1,
        entities: makeNodes([0], logA, logB, false),
        edges: [],
        description: `Set boundaries: accept H1 above ${logA.toFixed(3)}, accept H0 below ${logB.toFixed(3)}.`,
        codeLineNumber: 1,
        layout: "point",
        meta: {
            ...base,
            phase: "setup",
            decision: "running",
            steps: 0,
            trajectory: [0],
            increments: [],
        },
    };

    let step = 2;
    yield {
        stepNumber: step++,
        entities: makeNodes([0], logA, logB, false),
        edges: [],
        description: "The cumulative log-likelihood ratio starts at zero.",
        codeLineNumber: 2,
        layout: "point",
        meta: {
            ...base,
            phase: "setup",
            decision: "running",
            steps: 0,
            trajectory: [0],
            increments: [],
        },
    };
    for (let i = 0; i < steps; i += 1) {
        const reached = i === steps - 1 && decision !== "continue";
        yield {
            stepNumber: step++,
            entities: makeNodes(trajectory.slice(0, i + 2), logA, logB, false),
            edges: [],
            description: `Observation ${i + 1}: process ${observations[i]} and update the ratio.`,
            codeLineNumber: 3,
            layout: "point",
            meta: {
                ...base,
                phase: "sampling",
                decision: "running",
                steps: i + 1,
                trajectory: trajectory.slice(0, i + 2),
                increments: increments.slice(0, i + 1),
            },
        };
        yield {
            stepNumber: step++,
            entities: makeNodes(trajectory.slice(0, i + 2), logA, logB, reached),
            edges: [],
            description: `Observation ${i + 1} = ${observations[i]}: ratio ${(trajectory[i + 1] ?? 0).toFixed(3)}${reached ? `, stop with ${decision}` : ", continue"}.`,
            codeLineNumber: reached ? 4 : 5,
            layout: "point",
            meta: {
                ...base,
                phase: "sampling",
                decision: reached ? decision : "running",
                steps: i + 1,
                trajectory: trajectory.slice(0, i + 2),
                increments: increments.slice(0, i + 1),
            },
        };
    }

    yield {
        stepNumber: step,
        entities: makeNodes(trajectory, logA, logB, decision !== "continue"),
        edges: [],
        description: `Finished after ${steps} observation(s): ${decision}; final log-likelihood ratio ${ratio.toFixed(3)}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: {
            ...base,
            phase: "done",
            decision,
            steps,
            finalRatio: ratio,
            trajectory: trajectory.slice(),
            increments: increments.slice(),
            done: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of fixing the sample size in advance, look at the evidence as it arrives. Each observation nudges a running score up or down depending on which hypothesis predicted it better. Stop as soon as the score is convincingly high or low, and keep going only while the two hypotheses still explain the data about equally well.",
        invariants: [
            "The cumulative ratio is the sum of per-observation log-likelihood increments and starts at zero.",
            "A success adds log(p1/p0) and a failure adds log((1-p1)/(1-p0)).",
            "The upper boundary log((1-beta)/alpha) always lies above the lower boundary log(beta/(1-alpha)).",
            "Sampling stops exactly when the ratio leaves the open interval between the boundaries.",
        ],
        correctness:
            "By Wald's identity, stopping at the upper boundary yields a likelihood ratio of at least A = (1-beta)/alpha, so the probability of such a crossing under H0 is at most alpha. The symmetric argument at the lower boundary bounds the H1 error by beta. Because the increments are i.i.d. with a negative mean under H0 and a positive mean under H1, the random walk drifts to one boundary almost surely, so the test terminates with probability one. The test recomputes the increments and the trajectory from the observations and checks that the stopping decision matches the first boundary crossing.",
        complexityRationale:
            "Each observation costs one logarithm already precomputed and one addition, so the time is proportional to the number of observations consumed, O(k). The trajectory stores one value per observation, O(k) space. The expected stopping time is usually far smaller than a fixed-sample test with the same power.",
        uses: [
            "Online quality control on a manufacturing line",
            "Clinical trial monitoring for early efficacy or futility",
            "A/B test dashboards that stop as soon as the evidence is decisive",
        ],
        references: [
            "Wald, Sequential Analysis, Wiley, 1947",
            "Wald, Sequential Tests of Statistical Hypotheses, Annals of Mathematical Statistics, 1945",
            "Siegmund, Sequential Analysis: Tests and Confidence Intervals, Springer, 1985",
        ],
        workedExample:
            "With p0 = 0.5, p1 = 0.8, alpha = 0.05 and beta = 0.1 the boundaries are about 2.890 and -2.251. A success adds log(1.6) = 0.470 and a failure adds log(0.4) = -0.916. Starting from zero, six successes net 2.82, just short of the upper boundary; a seventh crosses it and the test accepts H1 after only a handful of trials.",
    },
    id: "sequential-probability-ratio-test",
    name: "Sequential Probability Ratio Test",
    category: "statistics-probability",
    complexity: { time: "O(k)", space: "O(k)" },
    defaultInput: {
        observations: [
            1, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 0, 1, 1,
            1,
        ],
        p0: 0.5,
        p1: 0.8,
        alpha: 0.05,
        beta: 0.1,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the observations and the two hypothesized rates with their error limits",
        "set the upper boundary log((1 - beta)/alpha) and the lower boundary log(beta/(1 - alpha))",
        "start the cumulative log-likelihood ratio at zero",
        "for each observation",
        "add log(p1/p0) after a success or log((1 - p1)/(1 - p0)) after a failure",
        "if the ratio leaves the interval accept H1 above the upper boundary or H0 below the lower one and stop",
        "otherwise draw the next observation; then report the decision and how many observations were used",
    ],
};

export default module;
