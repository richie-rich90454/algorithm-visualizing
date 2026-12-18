/**
 * prioritized-sweeping.ts - Prioritized Sweeping for a Grid MDP
 *
 * Value iteration updates every state on every pass, which wastes work on
 * states whose values barely move. Prioritized sweeping keeps a priority queue
 * of states ordered by their Bellman residual. It updates the most promising
 * state, then recomputes the residual of that state's predecessors, since their
 * values depend on it. On a 3x3 grid with a terminal goal this converges to the
 * optimal value function with far fewer updates than a full sweep.
 *
 * Time:  O(updates · A) for A actions, usually far below a full sweep
 * Space: O(S + E) for S states and E transitions
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const ROWS = 3;
const COLS = 3;
const GOAL = 2;
const ACTIONS: Array<{ name: string; dr: number; dc: number }> = [
    { name: "up", dr: -1, dc: 0 },
    { name: "down", dr: 1, dc: 0 },
    { name: "left", dr: 0, dc: -1 },
    { name: "right", dr: 0, dc: 1 },
];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { gamma?: number; theta?: number } | null) ?? {};
    const rawGamma = task.gamma ?? 0.9;
    const gamma = Number.isFinite(rawGamma) && rawGamma >= 0 && rawGamma < 1 ? rawGamma : 0.9;
    const rawTheta = task.theta ?? 1e-3;
    const theta = Number.isFinite(rawTheta) && rawTheta > 0 ? rawTheta : 1e-3;
    const stateCount = ROWS * COLS;

    const rowOf = (state: number): number => Math.floor(state / COLS);
    const colOf = (state: number): number => state % COLS;
    const step = (state: number, dr: number, dc: number): number => {
        const row = Math.min(ROWS - 1, Math.max(0, rowOf(state) + dr));
        const col = Math.min(COLS - 1, Math.max(0, colOf(state) + dc));
        return row * COLS + col;
    };
    const reward = (next: number): number => -0.04 + (next === GOAL ? 1 : 0);

    const values = new Array(stateCount).fill(0);
    const bestAction = new Array(stateCount).fill("-");

    const bellman = (state: number): { value: number; action: string } => {
        if (state === GOAL) return { value: 0, action: "terminal" };
        let best = -Infinity;
        let action = "-";
        for (const candidate of ACTIONS) {
            const next = step(state, candidate.dr, candidate.dc);
            const value = reward(next) + gamma * (values[next] ?? 0);
            if (value > best) {
                best = value;
                action = candidate.name;
            }
        }
        return { value: best, action };
    };

    const predecessors: number[][] = Array.from({ length: stateCount }, () => []);
    for (let state = 0; state < stateCount; state += 1) {
        if (state === GOAL) continue;
        for (const action of ACTIONS) {
            const next = step(state, action.dr, action.dc);
            if (!predecessors[next]!.includes(state)) predecessors[next]!.push(state);
        }
    }

    const priority = new Map<number, number>();
    const queue: Array<{ state: number; priority: number }> = [];
    for (let state = 0; state < stateCount; state += 1) {
        if (state === GOAL) continue;
        const residual = Math.abs(bellman(state).value - (values[state] ?? 0));
        if (residual > theta) {
            priority.set(state, residual);
            queue.push({ state, priority: residual });
        }
    }

    let stepNumber = 0;
    let updates = 0;
    let firstPop = true;

    const makeEntities = (active: number, comparing: Set<number>): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let state = 0; state < stateCount; state += 1) {
            let stateName: EntityState = "idle";
            if (state === GOAL) stateName = "sorted";
            if (comparing.has(state)) stateName = "comparing";
            if (state === active) stateName = "active";
            entities.push({
                id: `cell-${state}`,
                type: "cell" as const,
                label: `V=${(values[state] ?? 0).toFixed(3)} ${bestAction[state]}`,
                value: values[state] ?? 0,
                state: stateName,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: rowOf(state),
                    col: colOf(state),
                    state,
                    value: values[state] ?? 0,
                    action: bestAction[state],
                    priority: priority.get(state) ?? 0,
                },
            });
        }
        return entities;
    };

    const push = (
        description: string,
        line: number,
        active = -1,
        comparing: Set<number> = new Set(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber,
            entities: makeEntities(active, comparing),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                values: [...values],
                priorities: Object.fromEntries(priority),
                updates,
                gamma,
                theta,
                rows: ROWS,
                cols: COLS,
                ...extra,
            },
        };
        stepNumber += 1;
        return frame;
    };

    yield push(`3x3 grid MDP, goal at state ${GOAL}, gamma ${gamma}, theta ${theta}.`, 0);

    while (queue.length > 0) {
        if (firstPop) {
            firstPop = false;
            yield push(`${queue.length} state(s) have a residual above theta.`, 1);
        }
        let bestIndex = 0;
        for (let index = 1; index < queue.length; index += 1) {
            const candidate = queue[index]!;
            const current = queue[bestIndex]!;
            if (
                candidate.priority > current.priority ||
                (candidate.priority === current.priority && candidate.state < current.state)
            ) {
                bestIndex = index;
            }
        }
        const entry = queue.splice(bestIndex, 1)[0]!;
        if (priority.get(entry.state) !== entry.priority) {
            continue;
        }
        const state = entry.state;
        yield push(`Pop state ${state} with priority ${entry.priority.toFixed(4)}.`, 2, state);

        const previous = values[state] ?? 0;
        const result = bellman(state);
        values[state] = result.value;
        bestAction[state] = result.action;
        priority.delete(state);
        updates += 1;
        yield push(
            `V(${state}) ${previous.toFixed(3)} → ${result.value.toFixed(3)} using action ${result.action}.`,
            3,
            state,
            new Set(),
            { previous, updated: result.value },
        );

        const preds = predecessors[state] ?? [];
        yield push(
            `Predecessors of ${state}: ${preds.join(", ") || "none"}.`,
            4,
            state,
            new Set(preds),
        );

        const pushed: number[] = [];
        for (const predecessor of preds) {
            const residual = Math.abs(bellman(predecessor).value - (values[predecessor] ?? 0));
            if (residual > theta) {
                priority.set(predecessor, residual);
                queue.push({ state: predecessor, priority: residual });
                pushed.push(predecessor);
            } else {
                priority.delete(predecessor);
            }
        }
        if (pushed.length > 0) {
            yield push(
                `Push ${pushed.map((p) => `${p}(${(priority.get(p) ?? 0).toFixed(4)})`).join(", ")} back into the queue.`,
                5,
                state,
                new Set(pushed),
            );
        }
    }

    yield push(
        `Done after ${updates} update(s): every residual is at most theta.`,
        6,
        -1,
        new Set(),
        { maxPriority: Math.max(0, ...priority.values()) },
    );
}

const module: AlgorithmModule = {
    id: "prioritized-sweeping",
    name: "Prioritized Sweeping",
    category: "shortest-path",
    complexity: { time: "O(updates · A)", space: "O(S + E)" },
    defaultInput: { gamma: 0.9, theta: 1e-3 },
    visualType: "grid",
    run,
    pseudocode: [
        "V(s) ← 0 for every state; priority(s) ← |Bellman residual|",
        "while some state has priority above theta:",
        "s ← the state with the largest priority",
        "V(s) ← max over actions of reward + gamma · V(next)",
        "for each predecessor p of s:",
        "priority(p) ← |V(p) − Bellman(p)|; enqueue p when above theta",
        "done: V is the optimal value function",
    ],
    education: {
        intuition:
            "A state's value only needs another look when something it depends on changed. Prioritized sweeping uses that idea in reverse: after updating s, it visits every state that can move into s and requeues only those whose Bellman residual is still large. The largest residual is processed first, so the most inconsistent values are repaired early.",
        invariants: [
            "V is the current estimate and priority(s) is the stored residual |Bellman(s) − V(s)|.",
            "A stale queue entry never causes an update: it is discarded when its priority no longer matches.",
            "The goal is terminal with value 0 and is never updated.",
        ],
        correctness:
            "Each update sets V(s) to the exact Bellman backup with the current estimates, so residuals only change for s and its predecessors, which are precisely the states requeued. When the queue empties every residual is below theta, so the estimate satisfies the optimality equations up to theta. For a contraction with factor gamma the error to the true value is at most theta / (1 − gamma).",
        complexityRationale:
            "Each pop performs one backup over A actions and touches the predecessors of the updated state, so the cost is proportional to the number of updates times the average degree. Space holds the value table, the predecessor lists, and the queue. With a small theta the number of updates can approach a full sweep, but on grid MDPs it is usually far smaller.",
        uses: [
            "Planning in Markov decision processes with sparse transitions",
            "Reinforcement learning model-based backups",
            "Grid-world navigation and stochastic shortest-path problems",
        ],
        references: [
            "Moore and Atkeson, Prioritized Sweeping: Reinforcement Learning with Less Data and Less Time, 1993",
            "Sutton and Barto, Reinforcement Learning: An Introduction, 2018",
        ],
        workedExample:
            "The goal cell starts at value 0 and its neighbors have a large residual because entering the goal earns +1. The neighbor with the largest residual is updated first, which raises its value and requeues its own predecessors. Values settle outward from the goal, and updates far from it are postponed until they matter.",
    },
};

export default module;
