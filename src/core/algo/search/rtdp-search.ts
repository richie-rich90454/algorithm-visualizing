/**
 * rtdp-search.ts – Real-Time Dynamic Programming
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * RTDP solves a stochastic shortest-path MDP by focusing Bellman backups on the
 * states it actually reaches. Each trial starts at the start state, looks one
 * step ahead with the current value function, backs up the best action into the
 * current state, samples one outcome of that action, and moves on. Trials stop
 * at the goal or a step limit. Starting from an admissible heuristic, the values
 * climb toward the optimal cost-to-go while only touching states on sampled
 * trajectories, which is why RTDP scales to large state spaces where a full
 * sweep would not.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(trials · steps · |A| · |outcomes|)
 *   Space: O(|S|) for the values and the greedy policy
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - States are circle nodes labeled name:value; the goal is GREEN (sorted).
 *   - The current state is YELLOW (comparing); a backed-up state is PINK (path).
 *   - Action outcomes are directed edges labeled action:probability.
 *   - A sampled successor flashes GREEN (visited) as the trial moves there.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - With an admissible heuristic the values never exceed the optimum.
 *   - The greedy policy improves as the values improve.
 *   - Convergence is checked with the exact Bellman residual, not a lucky trial.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

export interface MdpOutcome {
    state: number;
    probability: number;
    cost: number;
}

export interface MdpAction {
    name: string;
    outcomes: MdpOutcome[];
}

export interface MdpProblem {
    stateNames: string[];
    actions: MdpAction[][];
    start: number;
    goal: number;
    heuristic?: number[];
    trials?: number;
    seed?: number;
}

type RtdpEvent =
    | { kind: "start"; values: number[] }
    | { kind: "trial"; trial: number; values: number[] }
    | { kind: "evaluate"; state: number; qValues: number[]; values: number[] }
    | {
          kind: "backup";
          state: number;
          action: number;
          q: number;
          oldValue: number;
          newValue: number;
          values: number[];
      }
    | {
          kind: "sample";
          state: number;
          action: number;
          next: number;
          probability: number;
          values: number[];
      }
    | { kind: "goal"; trial: number; steps: number; reached: boolean; values: number[] }
    | { kind: "converged"; trial: number; values: number[] }
    | { kind: "done"; startValue: number; policy: number[]; values: number[] };

export interface RtdpSolution {
    values: number[];
    policy: number[];
    converged: boolean;
    trialsUsed: number;
    events: RtdpEvent[];
}

const defaultProblem: MdpProblem = {
    stateNames: ["S", "A", "B", "G"],
    start: 0,
    goal: 3,
    heuristic: [0, 0, 0, 0],
    trials: 4000,
    seed: 7,
    actions: [
        [
            { name: "safe", outcomes: [{ state: 1, probability: 1, cost: 2 }] },
            {
                name: "risky",
                outcomes: [
                    { state: 3, probability: 0.5, cost: 1 },
                    { state: 2, probability: 0.5, cost: 1 },
                ],
            },
        ],
        [{ name: "to-goal", outcomes: [{ state: 3, probability: 1, cost: 1 }] }],
        [
            { name: "to-goal", outcomes: [{ state: 3, probability: 1, cost: 3 }] },
            { name: "to-A", outcomes: [{ state: 1, probability: 1, cost: 1 }] },
        ],
        [],
    ],
};

/**
 * Run RTDP trials on a stochastic shortest-path MDP.
 *
 * @param problem States, per-state actions with probabilistic outcomes, start, goal.
 * @returns Converged values, the greedy policy, and the trace of early trials.
 */
export function solveRtdp(problem: MdpProblem): RtdpSolution {
    const stateCount = problem.stateNames.length;
    const values = Array.from(
        { length: stateCount },
        (_, index) => problem.heuristic?.[index] ?? 0,
    );
    values[problem.goal] = 0;

    let seed = problem.seed ?? 12345;
    const random = (): number => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 4294967296;
    };

    const qOf = (state: number, actionIndex: number): number => {
        const action = (problem.actions[state] as MdpAction[])[actionIndex] as MdpAction;
        return action.outcomes.reduce(
            (sum, outcome) =>
                sum + outcome.probability * (outcome.cost + (values[outcome.state] as number)),
            0,
        );
    };

    const bestAction = (state: number): number => {
        const actions = problem.actions[state] ?? [];
        let best = 0;
        let bestQ = Number.POSITIVE_INFINITY;
        actions.forEach((_, index) => {
            const q = qOf(state, index);
            if (q < bestQ - 1e-12) {
                bestQ = q;
                best = index;
            }
        });
        return best;
    };

    const residual = (): number => {
        let worst = 0;
        for (let state = 0; state < stateCount; state += 1) {
            if (state === problem.goal || (problem.actions[state] ?? []).length === 0) continue;
            const q = qOf(state, bestAction(state));
            worst = Math.max(worst, Math.abs(q - (values[state] as number)));
        }
        return worst;
    };

    const events: RtdpEvent[] = [{ kind: "start", values: [...values] }];
    const maxTrials = problem.trials ?? 4000;
    const stepLimit = 40;
    const displayTrials = 8;
    const epsilon = 1e-9;
    let converged = false;
    let trialsUsed = 0;

    for (let trial = 0; trial < maxTrials; trial += 1) {
        trialsUsed = trial + 1;
        const display = trial < displayTrials;
        if (display) events.push({ kind: "trial", trial, values: [...values] });
        let state = problem.start;
        let steps = 0;

        while (state !== problem.goal && steps < stepLimit) {
            const actions = problem.actions[state] ?? [];
            if (actions.length === 0) break;
            const qValues = actions.map((_, index) => qOf(state, index));
            const actionIndex = bestAction(state);
            const q = qValues[actionIndex] as number;
            const oldValue = values[state] as number;
            values[state] = q;
            if (display) {
                events.push({
                    kind: "evaluate",
                    state,
                    qValues: [...qValues],
                    values: [...values],
                });
                events.push({
                    kind: "backup",
                    state,
                    action: actionIndex,
                    q,
                    oldValue,
                    newValue: q,
                    values: [...values],
                });
            }

            const action = actions[actionIndex] as MdpAction;
            let roll = random();
            let next = (action.outcomes[action.outcomes.length - 1] as MdpOutcome).state;
            let probability = action.outcomes[action.outcomes.length - 1]?.probability ?? 1;
            for (const outcome of action.outcomes) {
                if (roll < outcome.probability) {
                    next = outcome.state;
                    probability = outcome.probability;
                    break;
                }
                roll -= outcome.probability;
            }
            if (display) {
                events.push({
                    kind: "sample",
                    state,
                    action: actionIndex,
                    next,
                    probability,
                    values: [...values],
                });
            }
            state = next;
            steps += 1;
        }

        if (display) {
            events.push({
                kind: "goal",
                trial,
                steps,
                reached: state === problem.goal,
                values: [...values],
            });
        }
        if (residual() < epsilon) {
            converged = true;
            events.push({ kind: "converged", trial, values: [...values] });
            break;
        }
    }

    const policy = Array.from({ length: stateCount }, (_, state) =>
        state === problem.goal || (problem.actions[state] ?? []).length === 0
            ? -1
            : bestAction(state),
    );
    events.push({
        kind: "done",
        startValue: values[problem.start] as number,
        policy,
        values: [...values],
    });
    return { values, policy, converged, trialsUsed, events };
}

function makeEntities(
    problem: MdpProblem,
    values: number[],
    states: Map<number, EntityState>,
): VisualEntity[] {
    return problem.stateNames.map((name, index) => ({
        id: `state-${index}`,
        type: "node" as const,
        label: `${name}:${(values[index] ?? 0).toFixed(2)}`,
        value: values[index] ?? 0,
        state: states.get(index) ?? (index === problem.goal ? "sorted" : "idle"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, name },
    }));
}

function makeEdges(problem: MdpProblem): VisualEdge[] {
    const edges: VisualEdge[] = [];
    problem.actions.forEach((actions, state) => {
        actions.forEach((action) => {
            action.outcomes.forEach((outcome, position) => {
                edges.push({
                    id: `edge-${state}-${action.name}-${position}`,
                    sourceId: `state-${state}`,
                    targetId: `state-${outcome.state}`,
                    label: `${action.name}:${outcome.probability}`,
                    state: "idle",
                    directed: true,
                });
            });
        });
    });
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const raw = input as MdpProblem | null;
    const valid =
        !!raw &&
        typeof raw === "object" &&
        Array.isArray(raw.stateNames) &&
        raw.stateNames.length > 1 &&
        Array.isArray(raw.actions) &&
        raw.actions.length === raw.stateNames.length &&
        Number.isInteger(raw.start) &&
        raw.start >= 0 &&
        raw.start < raw.stateNames.length &&
        Number.isInteger(raw.goal) &&
        raw.goal >= 0 &&
        raw.goal < raw.stateNames.length;
    const problem = valid ? (raw as MdpProblem) : defaultProblem;
    const solution = solveRtdp(problem);
    const edges = makeEdges(problem);
    let stepNumber = 0;

    const emit = (
        values: number[],
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber,
            entities: makeEntities(problem, values, states),
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                converged: solution.converged,
                startValue: solution.values[problem.start],
                ...extra,
            },
        };
        stepNumber += 1;
        return frame;
    };

    for (const event of solution.events) {
        if (event.kind === "start") {
            yield emit(
                event.values,
                new Map(),
                "Start from the heuristic values, with the goal fixed at 0.",
                0,
                {
                    trials: solution.trialsUsed,
                },
            );
        } else if (event.kind === "trial") {
            yield emit(
                event.values,
                new Map([[problem.start, "comparing"]]),
                `Trial ${event.trial}: begin at the start state.`,
                1,
                {
                    trial: event.trial,
                },
            );
        } else if (event.kind === "evaluate") {
            yield emit(
                event.values,
                new Map([[event.state, "comparing"]]),
                `Evaluate actions at state ${problem.stateNames[event.state]}: Q = [${event.qValues.map((q) => q.toFixed(2)).join(", ")}].`,
                2,
                { state: event.state },
            );
        } else if (event.kind === "backup") {
            yield emit(
                event.values,
                new Map([[event.state, "path"]]),
                `Back up ${problem.stateNames[event.state]}: ${event.oldValue.toFixed(2)} → ${event.newValue.toFixed(2)} via action ${(problem.actions[event.state] as MdpAction[])[event.action]?.name}.`,
                3,
                { state: event.state, q: event.q },
            );
        } else if (event.kind === "sample") {
            yield emit(
                event.values,
                new Map([[event.next, "visited"]]),
                `Sample ${problem.stateNames[event.next]} with probability ${event.probability}.`,
                4,
                { from: event.state, to: event.next },
            );
        } else if (event.kind === "goal") {
            yield emit(
                event.values,
                new Map([[problem.goal, "sorted"]]),
                event.reached
                    ? `Trial ${event.trial} reached the goal in ${event.steps} step(s).`
                    : `Trial ${event.trial} hit the step limit after ${event.steps} step(s).`,
                5,
                { trial: event.trial, steps: event.steps, reached: event.reached },
            );
        } else if (event.kind === "converged") {
            yield emit(
                event.values,
                new Map(),
                `Bellman residual below tolerance after ${event.trial + 1} trial(s): the greedy policy converged.`,
                6,
                { trial: event.trial },
            );
        } else {
            const states = new Map<number, EntityState>();
            event.policy.forEach((action, state) => {
                if (action >= 0) states.set(state, "sorted");
            });
            yield emit(
                event.values,
                states,
                `Done: start value ${event.startValue.toFixed(3)}; greedy policy ${event.policy.map((action, state) => `${problem.stateNames[state]}→${action >= 0 ? (problem.actions[state] as MdpAction[])[action]?.name : "-"}`).join(", ")}.`,
                7,
                { startValue: event.startValue },
            );
        }
    }
}

const module: AlgorithmModule = {
    id: "rtdp-search",
    name: "Real-Time Dynamic Programming",
    category: "searching",
    complexity: { time: "O(trials·steps·|A|·|outcomes|)", space: "O(|S|)" },
    defaultInput: defaultProblem,
    visualType: "graph",
    run,
    pseudocode: [
        "start with heuristic values V(s), and V(goal) = 0",
        "repeat a trial: set the current state to the start",
        "evaluate every action Q(s,a) = Σ p·(cost + V(s'))",
        "back up V(s) ← the best Q value and choose the greedy action",
        "sample a successor of the greedy action and move there",
        "stop the trial at the goal or at the step limit",
        "if the Bellman residual is below tolerance, the policy has converged",
        "done: return the value of the start state and the greedy policy",
    ],
    education: {
        intuition:
            "Full value iteration updates every state even though most are irrelevant to the start. RTDP spends its updates where the agent actually goes: it backs up the current state, follows the greedy action to a sampled successor, and repeats. Values of frequently visited states sharpen first, which pulls the greedy policy toward the goal.",
        invariants: [
            "With an admissible heuristic, V(s) never exceeds the optimal cost-to-go.",
            "Each backup is the exact Bellman backup of one state under the current values.",
            "The greedy policy is always proper once the values converge on this MDP.",
        ],
        correctness:
            "RTDP applies the Bellman operator to one state at a time. Starting below the fixed point and applying a monotone operator keeps values below it and non-decreasing. If every state is visited infinitely often, the values converge to the unique fixed point, which for a proper stochastic shortest-path MDP is the optimal cost-to-go. The residual test certifies that the fixed point has been reached.",
        complexityRationale:
            "Each trial performs at most one backup per step, and each backup scans every action and outcome, so a trial costs O(steps · |A| · |outcomes|). Values and the policy need one entry per state, O(|S|), independent of the number of trials.",
        uses: [
            "Probabilistic planning and reinforcement learning in large MDPs",
            "Robot navigation with stochastic motion",
            "Teaching asynchronous value iteration and trial-based backups",
        ],
        references: [
            "Barto, Bradtke and Singh, Learning to Act Using Real-Time Dynamic Programming, Artificial Intelligence, 1995",
            "Sutton and Barto, Reinforcement Learning: An Introduction, Chapter 4",
        ],
        workedExample:
            "In the default MDP, risky reaches the goal with cost 1 half the time and state B otherwise. Once V(B) = 2, risky is worth 1 + 0.5·2 = 2, beating safe at 2 + V(A) = 3, so the start state converges to 2.",
    },
};

export default module;
