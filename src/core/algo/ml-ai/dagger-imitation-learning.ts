/**
 * dagger-imitation-learning.ts - DAgger Dataset Aggregation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Behavior cloning trains a policy on states the expert happens to visit, but
 * the learner then drifts into states the expert never showed. DAgger fixes
 * this by letting the learner act, asking the expert to label every state the
 * learner reaches, and adding those labels to the training set before the next
 * round. On a small stabilizing task the learner policy converges to the
 * expert policy as the aggregated data covers the reachable states.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * H * S * d^2) for T rounds, H steps, S starts, d features
 *   Space: O(T * H * S) for the aggregated data set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each node is a (state, action) pair; expert labels and visited states
 *     are distinguished by their labels.
 *   - Frames show the fit, the rollout, the expert query, and the aggregation.
 *   - meta carries the final weights and the aggregated data set.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Deterministic linear congruential generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

const clamp = (value: number): number => Math.max(-1, Math.min(1, value));

/** Least squares for action on [state, 1]; returns [slope, intercept]. */
function fitPolicy(states: number[], actions: number[]): [number, number] {
    const n = states.length;
    if (n === 0) {
        return [0, 0];
    }
    let ss = 0;
    let sa = 0;
    let sss = 0;
    let ssa = 0;
    for (let i = 0; i < n; i += 1) {
        const s = states[i] ?? 0;
        const a = actions[i] ?? 0;
        ss += s;
        sa += a;
        sss += s * s;
        ssa += s * a;
    }
    const denom = n * sss - ss * ss;
    if (Math.abs(denom) < 1e-12) {
        return [0, sa / n];
    }
    const slope = (n * ssa - ss * sa) / denom;
    const intercept = (sa - slope * ss) / n;
    return [slope, intercept];
}

function datasetNodes(
    states: number[],
    actions: number[],
    visits: Array<{ state: number; action: number; expert: number }>,
    highlightVisit: boolean,
): VisualEntity[] {
    const nodes: VisualEntity[] = states.map((state, index) => ({
        id: `data-${index}`,
        type: "node" as const,
        label: "E",
        value: [state, actions[index] ?? 0],
        state: "visited" as EntityState,
        x: state,
        y: actions[index] ?? 0,
        width: 0,
        height: 0,
        metadata: { index, state, action: actions[index] ?? 0, source: "expert" },
    }));
    visits.forEach((visit, index) => {
        nodes.push({
            id: `visit-${index}`,
            type: "node" as const,
            label: highlightVisit ? "Q" : "L",
            value: [visit.state, visit.expert],
            state: (highlightVisit ? "comparing" : "active") as EntityState,
            x: visit.state,
            y: highlightVisit ? visit.expert : visit.action,
            width: 0,
            height: 0,
            metadata: { index, state: visit.state, learner: visit.action, expert: visit.expert },
        });
    });
    return nodes;
}

/** The DAgger generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as { rounds?: number; horizon?: number; starts?: number; seed?: number } | null
    ) ?? {};
    const seed = Math.floor(Number(task.seed ?? 9)) || 9;
    const rounds = Math.min(12, Math.max(1, Math.floor(Number(task.rounds ?? 6)) || 6));
    const horizon = Math.min(10, Math.max(1, Math.floor(Number(task.horizon ?? 4)) || 4));
    const startsCount = Math.min(6, Math.max(1, Math.floor(Number(task.starts ?? 3)) || 3));
    const rng = makeRng(seed);
    const dt = 0.5;

    const expert = (state: number): number => clamp(-state);
    const states: number[] = [];
    const actions: number[] = [];
    for (let i = 0; i < 6; i += 1) {
        const state = -1 + 2 * rng();
        states.push(state);
        actions.push(expert(state));
    }
    const starts = Array.from({ length: startsCount }, () => -1 + 2 * rng());
    let weights: [number, number] = [0, 0];

    yield {
        stepNumber: 0,
        entities: datasetNodes(states, actions, [], false),
        edges: [],
        description: `Initial expert data set of ${states.length} states; learner starts constant at zero.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { phase: "init", size: states.length, slope: 0, intercept: 0 },
    };
    let step = 1;
    const errorHistory: number[] = [];

    for (let round = 0; round < rounds; round += 1) {
        weights = fitPolicy(states, actions);
        yield {
            stepNumber: step,
            entities: datasetNodes(states, actions, [], false),
            edges: [],
            description: `Round ${round + 1}: fitted learner ${weights[0].toFixed(3)} s + ${weights[1].toFixed(3)} on ${states.length} labels.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { phase: "fit", round, slope: weights[0], intercept: weights[1], size: states.length },
        };
        step += 1;

        const visits: Array<{ state: number; action: number; expert: number }> = [];
        for (const start of starts) {
            let state = start;
            for (let h = 0; h < horizon; h += 1) {
                const action = clamp(weights[0] * state + weights[1]);
                visits.push({ state, action, expert: expert(state) });
                state = clamp(state + action * dt);
            }
        }

        yield {
            stepNumber: step,
            entities: datasetNodes(states, actions, visits, false),
            edges: [],
            description: `Rolled out the learner for ${visits.length} visited states.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { phase: "rollout", round, visits: visits.length },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: datasetNodes(states, actions, visits, true),
            edges: [],
            description: `Queried the expert on every visited state.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { phase: "query", round, visits: visits.length },
        };
        step += 1;

        for (const visit of visits) {
            states.push(visit.state);
            actions.push(visit.expert);
        }

        yield {
            stepNumber: step,
            entities: datasetNodes(states, actions, [], false),
            edges: [],
            description: `Aggregated the new labels; data set now holds ${states.length} states.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { phase: "aggregate", round, size: states.length },
        };
        step += 1;

        const error =
            visits.reduce((sum, visit) => sum + Math.abs(visit.action - visit.expert), 0) /
            Math.max(1, visits.length);
        errorHistory.push(error);
        yield {
            stepNumber: step,
            entities: datasetNodes(states, actions, [], false),
            edges: [],
            description: `Mean learner-expert gap on visited states: ${error.toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "point",
            meta: { phase: "check", round, error },
        };
        step += 1;
    }

    weights = fitPolicy(states, actions);
    yield {
        stepNumber: step,
        entities: datasetNodes(states, actions, [], false),
        edges: [],
        description: `Done: aggregated learner ${weights[0].toFixed(3)} s + ${weights[1].toFixed(3)} from ${states.length} expert labels.`,
        codeLineNumber: 6,
        layout: "point",
        meta: {
            phase: "done",
            slope: weights[0],
            intercept: weights[1],
            size: states.length,
            dataStates: states,
            dataActions: actions,
            errorHistory,
        },
    };
}

/** The DAgger module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A policy trained only on expert demonstrations never sees the states it creates once it acts. DAgger closes that loop: run the current learner, ask the expert what should have been done in each state the learner reached, add those answers to the data, retrain, and repeat. The data set gradually covers the learner's own mistakes, so the final policy is good on the states that actually occur.",
        invariants: [
            "Every newly added label comes from the expert, not the learner.",
            "The aggregated data set only grows between rounds.",
            "The learner is refit by least squares on the whole aggregated set.",
        ],
        correctness:
            "At each round the learner minimizes the squared error on a distribution of states induced by previous learners. Adding expert labels on the current learner's state distribution makes the training distribution approach the one the learner induces. No-regret analysis bounds the average loss by the expert loss plus a term that vanishes as the number of rounds grows, which is the DAgger guarantee.",
        complexityRationale:
            "Each round rolls out S starts for H steps, producing S times H states, and refits a two-parameter least squares model on the aggregated data. Over T rounds the time is O(T H S) for the rollouts plus the fitting cost, and the data set stores O(T H S) states.",
        uses: [
            "Training driving policies that must recover from their own errors",
            "Robot manipulation from a human teleoperator",
            "Game-playing agents that learn from a strong heuristic",
        ],
        references: [
            "Ross, Gordon, and Bagnell, A Reduction of Imitation Learning and Structured Prediction to No-Regret Online Learning, 2011",
            "Ross and Bagnell, Efficient Reductions for Imitation Learning, 2010",
        ],
        workedExample:
            "The expert stabilizes the scalar state with action minus the state. The learner starts at a constant zero and drifts, but each round the expert labels the drifted states, and after several rounds the fitted slope approaches minus one with a small intercept.",
    },
    id: "dagger-imitation-learning",
    name: "DAgger Imitation Learning",
    category: "ml-ai",
    complexity: { time: "O(T * H * S * d^2)", space: "O(T * H * S)" },
    defaultInput: { rounds: 6, horizon: 4, starts: 3, seed: 9 },
    visualType: "point",
    run,
    pseudocode: [
        "initialize a small expert-labeled data set and a constant learner",
        "for each imitation round fit the learner by least squares on all data",
        "roll out the learner and record the visited states",
        "query the expert for an action at every visited state",
        "append the new expert labels to the data set",
        "check the learner's error against the expert",
        "done: return the aggregated learner",
    ],
};

export default module;
