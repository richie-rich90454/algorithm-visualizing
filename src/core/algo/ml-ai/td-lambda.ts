/**
 * td-lambda.ts - TD(lambda) with Eligibility Traces
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * TD(lambda) blends one-step temporal-difference learning with Monte Carlo
 * returns. The backward view keeps an eligibility trace for every state: a
 * visit raises that state's trace, and the trace decays by gamma times lambda
 * each step. The TD error of the current transition is then spread over all
 * states in proportion to their traces. With lambda = 0 only the current state
 * is updated, while lambda = 1 keeps credit flowing back to the start of the
 * episode. A deterministic walk along a corridor makes every update replayable.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(episodes * steps * states)
 *   Space: O(states) for values and traces
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per corridor state at its current value.
 *   - The current state is highlighted, traced states are marked as on the
 *     path, and all other states are dimmed.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

function makeNodes(
    values: number[],
    traces: number[],
    current: number,
    terminal: number,
): VisualEntity[] {
    return values.map((value, index) => {
        let state: EntityState = "unvisited";
        if (index === current) {
            state = "active";
        } else if ((traces[index] ?? 0) > 1e-12) {
            state = "path";
        } else if (index === terminal) {
            state = "sorted";
        }
        return {
            id: `state-${index}`,
            type: "node" as const,
            label: `V=${value.toFixed(3)}`,
            value,
            state,
            x: index,
            y: value,
            width: 0,
            height: 0,
            metadata: { index, value, trace: traces[index] ?? 0 },
        };
    });
}

function makeEdges(states: number): VisualEdge[] {
    const edges: VisualEdge[] = [];
    for (let index = 0; index + 1 < states; index += 1) {
        edges.push({
            id: `edge-${index}-${index + 1}`,
            sourceId: `state-${index}`,
            targetId: `state-${index + 1}`,
            label: "",
            state: "idle" as const,
            directed: true,
        });
    }
    return edges;
}

/** The TD(lambda) generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as {
            states?: number;
            episodes?: number;
            alpha?: number;
            gamma?: number;
            lambda?: number;
            terminalReward?: number;
            stepReward?: number;
        } | null
    ) ?? {};
    const states = Math.min(12, Math.max(3, Math.floor(Number(task.states ?? 6)) || 6));
    const episodes = Math.min(30, Math.max(1, Math.floor(Number(task.episodes ?? 8)) || 8));
    const alpha = Number.isFinite(Number(task.alpha)) ? Math.min(1, Math.max(0.01, Number(task.alpha))) : 0.2;
    const gamma = Number.isFinite(Number(task.gamma)) ? Math.min(0.99, Math.max(0, Number(task.gamma))) : 0.9;
    const lambda = Number.isFinite(Number(task.lambda)) ? Math.min(1, Math.max(0, Number(task.lambda))) : 0.7;
    const terminalReward = Number.isFinite(Number(task.terminalReward)) ? Number(task.terminalReward) : 1;
    const stepReward = Number.isFinite(Number(task.stepReward)) ? Number(task.stepReward) : -0.02;

    const terminal = states - 1;
    const values = new Array<number>(states).fill(0);
    const traces = new Array<number>(states).fill(0);
    const edges = makeEdges(states);
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        current: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeNodes(values, traces, current, terminal),
        edges,
        description,
        codeLineNumber,
        layout: "point",
        meta: {
            values: [...values],
            traces: [...traces],
            current,
            alpha,
            gamma,
            lambda,
            ...extra,
        },
    });

    yield frame("Initialize every state value and every eligibility trace to zero.", 0, 0);
    step += 1;

    for (let episode = 1; episode <= episodes; episode += 1) {
        yield frame(`Episode ${episode} of ${episodes}: begin a new walk from the start state.`, 1, 0, {
            episode,
        });
        step += 1;

        let state = 0;
        traces.fill(0);
        yield frame("Reset the position to state zero and clear all eligibility traces.", 2, state, {
            episode,
        });
        step += 1;

        while (state < terminal) {
            const next = state + 1;
            const reward = next === terminal ? terminalReward : stepReward;

            yield frame(`Step from state ${state} to state ${next}.`, 3, state, { episode, reward });
            step += 1;

            yield frame(`Observe reward ${reward.toFixed(3)} and next state ${next}.`, 4, state, {
                episode,
                reward,
                nextState: next,
            });
            step += 1;

            const delta = reward + gamma * (values[next] ?? 0) - (values[state] ?? 0);
            yield frame(`TD error delta = ${delta.toFixed(4)}.`, 5, state, {
                episode,
                reward,
                nextState: next,
                delta,
            });
            step += 1;

            traces[state] = (traces[state] ?? 0) + 1;
            for (let index = 0; index < states; index += 1) {
                values[index] = (values[index] ?? 0) + alpha * delta * (traces[index] ?? 0);
            }
            yield frame("Raise the current trace and update every value by alpha times delta times its trace.", 6, state, {
                episode,
                reward,
                nextState: next,
                delta,
            });
            step += 1;

            for (let index = 0; index < states; index += 1) {
                traces[index] = gamma * lambda * (traces[index] ?? 0);
            }
            yield frame("Decay every trace by gamma times lambda.", 7, state, {
                episode,
                reward,
                nextState: next,
                delta,
            });
            step += 1;

            state = next;
        }
    }

    yield frame(`Done: the learned values are ${values.map((value) => value.toFixed(3)).join(", ")}.`, 8, terminal, {
        converged: true,
    });
}

/** The TD(lambda) module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "When an outcome arrives, it should change not only the value of the state just left, but also the values of states visited earlier that may have contributed. Eligibility traces are short-term memories that mark recently visited states. A state's trace fades by gamma times lambda each step, so the TD error is credited strongly to recent states and weakly to distant ones. Setting lambda to zero forgets everything except the last state; setting it to one never forgets within an episode.",
        invariants: [
            "Every eligibility trace is nonnegative and decays geometrically.",
            "With lambda = 0 the update reduces to ordinary one-step TD learning.",
            "With lambda = 1 and alpha small, the updates approach the Monte Carlo return.",
        ],
        correctness:
            "The backward view is algebraically equivalent to averaging n-step returns with weights (1 - lambda) lambda^(n-1), truncated at the end of the episode. Each TD error therefore contributes to every earlier state in proportion to how much of the intervening return it explains. For a fixed policy and a decreasing step size, the values converge to the policy's value function.",
        complexityRationale:
            "Each step updates all states once for the trace decay and once for the value change, so a step costs O(states). Across episodes and steps this gives O(episodes * steps * states) time, while values and traces need O(states) space.",
        uses: [
            "Temporal credit assignment in reinforcement learning",
            "Online prediction with delayed rewards",
            "Classic TD(lambda) and eligibility-trace control",
        ],
        references: [
            "Sutton, Learning to Predict by the Methods of Temporal Differences, Machine Learning, 1988",
            "Sutton and Barto, Reinforcement Learning: An Introduction, Chapter 12",
        ],
        workedExample:
            "A three-state corridor pays -0.02 per step and +1 at the end. With gamma = 0.9, lambda = 0.7, and alpha = 0.2, the first episode leaves a positive trace behind the terminal transition, so the start state's value rises even though it was never directly rewarded. Later episodes push value backward until the start state approaches the discounted return.",
    },
    id: "td-lambda",
    name: "TD(lambda) with Eligibility Traces",
    category: "ml-ai",
    complexity: { time: "O(episodes * steps * states)", space: "O(states)" },
    defaultInput: {
        states: 6,
        episodes: 8,
        alpha: 0.2,
        gamma: 0.9,
        lambda: 0.7,
        terminalReward: 1,
        stepReward: -0.02,
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize every value V(s) and every trace e(s) to zero",
        "for each episode",
        "start at the initial state and clear all traces",
        "for each step until the terminal state",
        "observe the reward r and the next state s'",
        "compute the TD error delta = r + gamma V(s') - V(s)",
        "raise e(s) by one and update V(u) += alpha delta e(u) for every u",
        "decay every trace e(u) = gamma lambda e(u)",
        "done: report the learned state values",
    ],
};

export default module;
