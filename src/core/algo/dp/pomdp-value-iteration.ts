/**
 * pomdp-value-iteration.ts - Finite-Horizon POMDP Value Iteration.
 *
 * In a partially observable Markov decision process the controller does not see
 * the state; it keeps a belief, a probability distribution over states. After an
 * action and an observation, Bayes' rule turns the belief into a new one. The
 * value of a belief is the best immediate reward plus the discounted expected
 * value of the updated beliefs, computed here by exact backward induction on a
 * grid over the belief simplex.
 *
 * Time O(H * G * |A| * |O| * |S|^2) on a G-point grid, space O(H * G).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    horizon?: number;
    gridPoints?: number;
    gamma?: number;
    initialBelief?: number;
}

const STATES = ["tiger-left", "tiger-right"];
const ACTIONS = ["listen", "open-left", "open-right"];
const OBSERVATIONS = ["hear-left", "hear-right"];

// Transition model: listening keeps the state, opening resets the tiger.
const TRANSITION: number[][][] = [
    [
        [1, 0],
        [0.5, 0.5],
        [0.5, 0.5],
    ],
    [
        [0, 1],
        [0.5, 0.5],
        [0.5, 0.5],
    ],
];

// Observation model: hearing is 85 percent accurate.
const OBSERVATION: number[][] = [
    [0.85, 0.15],
    [0.15, 0.85],
];

const REWARD: number[][] = [
    [-1, 10, -100],
    [-1, -100, 10],
];

interface Solution {
    value: number;
    action: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const horizon = Number.isFinite(task.horizon)
        ? Math.max(1, Math.min(6, Math.floor(Number(task.horizon))))
        : 3;
    const gridPoints = Number.isFinite(task.gridPoints)
        ? Math.max(3, Math.min(21, Math.floor(Number(task.gridPoints))))
        : 9;
    const gamma = Number.isFinite(task.gamma) ? Math.min(1, Math.max(0, Number(task.gamma))) : 0.95;
    const initialBelief = Number.isFinite(task.initialBelief)
        ? Math.min(1, Math.max(0, Number(task.initialBelief)))
        : 0.5;

    const beliefs: number[][] = [];
    for (let i = 0; i < gridPoints; i += 1) {
        const p = i / (gridPoints - 1);
        beliefs.push([p, 1 - p]);
    }

    const memo = new Map<string, Solution>();
    const key = (belief: number[], h: number): string =>
        `${h}|${(belief[0] ?? 0).toFixed(12)}|${(belief[1] ?? 0).toFixed(12)}`;

    const observe = (
        belief: number[],
        action: number,
        observation: number,
    ): { po: number; next: number[] } => {
        const joint = [0, 0];
        for (let s = 0; s < STATES.length; s += 1) {
            for (let next = 0; next < STATES.length; next += 1) {
                joint[next] =
                    (joint[next] ?? 0) + (belief[s] ?? 0) * (TRANSITION[s]?.[action]?.[next] ?? 0);
            }
        }
        const weighted = joint.map((mass, next) => mass * (OBSERVATION[next]?.[observation] ?? 0));
        const po = weighted.reduce((sum, mass) => sum + mass, 0);
        return { po, next: po > 0 ? weighted.map((mass) => mass / po) : [0.5, 0.5] };
    };

    const solve = (belief: number[], h: number): Solution => {
        if (h === 0) return { value: 0, action: -1 };
        const cacheKey = key(belief, h);
        const cached = memo.get(cacheKey);
        if (cached) return cached;
        let best = -Infinity;
        let bestAction = -1;
        for (let action = 0; action < ACTIONS.length; action += 1) {
            let immediate = 0;
            for (let s = 0; s < STATES.length; s += 1) {
                immediate += (belief[s] ?? 0) * (REWARD[s]?.[action] ?? 0);
            }
            let continuation = 0;
            for (let observation = 0; observation < OBSERVATIONS.length; observation += 1) {
                const { po, next } = observe(belief, action, observation);
                if (po > 0) continuation += po * solve(next, h - 1).value;
            }
            const total = immediate + gamma * continuation;
            if (total > best) {
                best = total;
                bestAction = action;
            }
        }
        const result = { value: best, action: bestAction };
        memo.set(cacheKey, result);
        return result;
    };

    const table: Solution[][] = [];
    for (let h = 0; h <= horizon; h += 1) {
        table.push(beliefs.map((belief) => solve(belief, h)));
    }

    let step = 0;
    let shownHorizon = 0;
    let shownBelief = -1;
    const snap = (
        description: string,
        line: number,
        active: [number, number] | null,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let h = 0; h <= horizon; h += 1) {
            for (let i = 0; i < gridPoints; i += 1) {
                const known = h < shownHorizon || (h === shownHorizon && i <= shownBelief);
                const solution = table[h]?.[i];
                const isActive = active !== null && active[0] === h && active[1] === i;
                const state: EntityState = isActive ? "comparing" : known ? "sorted" : "idle";
                entities.push({
                    id: `cell-${h}-${i}`,
                    type: "cell",
                    label: known && solution ? solution.value.toFixed(2) : "-",
                    value: known && solution ? solution.value : 0,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row: h,
                        col: i,
                        belief: beliefs[i]?.[0] ?? 0,
                        action: known && solution ? (ACTIONS[solution.action] ?? "none") : "none",
                        known,
                    },
                });
            }
        }
        const initial = solve([initialBelief, 1 - initialBelief], horizon);
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                horizon,
                gamma,
                gridPoints,
                states: [...STATES],
                actions: [...ACTIONS],
                observations: [...OBSERVATIONS],
                rows: horizon + 1,
                cols: gridPoints,
                initialBelief,
                initialValue: initial.value,
                initialAction: ACTIONS[initial.action] ?? "none",
                ...extra,
            },
        };
    };

    yield snap("Tiger POMDP: two hidden states, three actions, two noisy observations.", 0, null);
    step += 1;
    yield snap("At horizon zero no reward is left, so every belief has value zero.", 1, [
        0,
        gridPoints - 1,
    ]);
    step += 1;

    for (let h = 1; h <= horizon; h += 1) {
        yield snap(`Backward induction for horizon ${h}.`, 2, [h, 0]);
        step += 1;
        for (let i = 0; i < gridPoints; i += 1) {
            shownHorizon = h;
            shownBelief = i;
            const belief = beliefs[i] as number[];
            const solution = table[h]?.[i] as Solution;
            yield snap(`Belief ${belief[0]?.toFixed(2)} on tiger-left at horizon ${h}.`, 3, [h, i]);
            step += 1;
            const immediate = ACTIONS.map((_, action) =>
                belief.reduce((sum, mass, s) => sum + mass * (REWARD[s]?.[action] ?? 0), 0),
            );
            yield snap(
                `Immediate rewards: ${immediate.map((value, action) => `${ACTIONS[action]} ${value.toFixed(2)}`).join(", ")}.`,
                4,
                [h, i],
                { immediate },
            );
            step += 1;
            const branchProbabilities: number[] = [];
            const branchValues: number[] = [];
            for (let observation = 0; observation < OBSERVATIONS.length; observation += 1) {
                const { po, next } = observe(belief, solution.action, observation);
                branchProbabilities.push(po);
                branchValues.push(solve(next, h - 1).value);
            }
            yield snap(
                `Observation probabilities ${branchProbabilities.map((p) => p.toFixed(3)).join(", ")} weight the continuation values ${branchValues.map((v) => v.toFixed(2)).join(", ")}.`,
                6,
                [h, i],
                { branchProbabilities, branchValues },
            );
            step += 1;
            yield snap(
                `Best action ${ACTIONS[solution.action]} gives value ${solution.value.toFixed(3)}.`,
                7,
                [h, i],
                { value: solution.value, actionIndex: solution.action },
            );
            step += 1;
            yield snap(`Store ${solution.value.toFixed(3)} in the table at horizon ${h}.`, 5, [
                h,
                i,
            ]);
            step += 1;
        }
    }

    const initial = solve([initialBelief, 1 - initialBelief], horizon);
    yield snap(
        `Done: at belief ${initialBelief.toFixed(2)} the optimal action is ${ACTIONS[initial.action]} with value ${initial.value.toFixed(3)}.`,
        8,
        [horizon, beliefs.findIndex((b) => Math.abs((b[0] ?? 0) - initialBelief) < 1e-9)],
    );
}

const module: AlgorithmModule = {
    id: "pomdp-value-iteration",
    name: "POMDP Value Iteration (Tiger)",
    category: "dynamic-programming",
    complexity: { time: "O(H G |A| |O| |S|^2)", space: "O(H G)" },
    defaultInput: { horizon: 3, gridPoints: 9, gamma: 0.95, initialBelief: 0.5 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up states, actions, observations, rewards, and the transition model",
        "the value at horizon zero is zero for every belief",
        "for each horizon from one to H",
        "for each belief on a grid over the simplex",
        "for each action, compute the immediate expected reward",
        "store the value and best action for this belief and horizon",
        "for each observation, update the belief and weight it by its probability",
        "add the discounted continuation value and keep the best action",
        "done: report the value and action at the initial belief",
    ],
    education: {
        intuition:
            "The controller cannot see the tiger, so it acts on a belief: a probability for each hidden state. Listening is cheap and sharpens the belief; opening a door pays a lot when the belief is right and loses a lot when it is wrong. Backward induction over horizons evaluates each belief by trying every action, averaging over the observations it might produce, and continuing optimally from the updated beliefs.",
        invariants: [
            "Every belief stays on the probability simplex after an update.",
            "The horizon-zero value is zero regardless of the belief.",
            "The stored action at a belief is the argmax of the one-step reward plus discounted continuation.",
        ],
        correctness:
            "The Bellman equation for a POMDP expresses the value of a belief as the maximum over actions of the immediate reward plus the discounted expectation over observations of the value of the Bayes-updated belief. The recursion applies this equation at every horizon, and the base case is exact because no decisions remain. Induction on the horizon shows the computed table equals the optimal value of every belief on the grid, and the maximizing action is an optimal first action.",
        complexityRationale:
            "There are H times G grid cells. Evaluating one cell tries each action and each observation, and each observation update touches every state pair, giving O(|A| |O| |S|^2) work per cell. The memoized recursion stores one value per visited belief and horizon, for O(H G) grid storage plus the cached updates.",
        uses: [
            "Robot navigation with uncertain sensors",
            "Medical treatment planning under hidden disease states",
            "Dialogue management where the user intent is not directly observed",
        ],
        references: [
            "Kaelbling, Littman, and Cassandra, Planning and Acting in Partially Observable Stochastic Domains, Artificial Intelligence, 1998",
            "Sutton and Barto, Reinforcement Learning: An Introduction, partially observable chapter",
            "Astrom, Optimal Control of Markov Processes with Incomplete State Information, 1965",
        ],
        workedExample:
            "Starting at belief 0.5 before any sound, listening costs 1 but its observation moves the belief to about 0.85 or 0.15. Opening immediately is worth 0.5 times 10 plus 0.5 times -100, a large loss. With one step left, listening is only worthwhile if the improved belief makes the later open decision much safer, which the table shows horizon by horizon.",
    },
};

export default module;
