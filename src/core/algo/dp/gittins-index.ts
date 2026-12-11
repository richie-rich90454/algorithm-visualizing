/**
 * gittins-index.ts - Gittins Index for Multi-Armed Bandits
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each arm is a finite Markov chain with a reward per state. The Gittins index
 * of a state is the best achievable reward rate if you may play that arm and
 * stop whenever you like:
 *
 *   index(s) = sup over stopping times T of
 *              E[sum_{t=0..T} r(S_t) | S_0 = s] / E[T + 1].
 *
 * For a trial value lambda define the excess value
 *
 *   W(s) = r(s) - lambda + max(0, sum_t P(s,t) W(t)).
 *
 * Then index(s) >= lambda exactly when W(s) >= 0, so a binary search on
 * lambda locates each index. Solving W is a value iteration that converges
 * monotonically from r - lambda.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(A * S^2 * B * K) for B search steps and K value sweeps
 *   Space: O(A * S^2) for the transition matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each arm has an index row and an excess-value row in the grid.
 *   - The state under search is comparing; its excess row is active.
 *   - Finished indices are green.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The index always lies between the smallest and largest reward.
 *   - If every state pays the same reward, the index equals that reward.
 *   - Playing the arm with the largest index at each decision is optimal.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Arm {
    name: string;
    rewards: number[];
    transitions: number[][];
}

/** Least fixed point of the excess-value equation for a trial index. */
function solveExcess(
    rewards: number[],
    transitions: number[][],
    lambda: number,
): { w: number[]; sweeps: number; converged: boolean } {
    const n = rewards.length;
    let w = rewards.map((reward) => reward - lambda);
    // shortcut: the 200-sweep cap is ample for these small chains; use policy
    // iteration if indices for much larger chains must be exact.
    for (let sweep = 0; sweep < 200; sweep += 1) {
        const next = w.map((_value, state) => {
            let continuation = 0;
            for (let target = 0; target < n; target += 1) {
                continuation += (transitions[state]?.[target] ?? 0) * (w[target] ?? 0);
            }
            return (rewards[state] ?? 0) - lambda + Math.max(0, continuation);
        });
        let diff = 0;
        for (let state = 0; state < n; state += 1) {
            diff = Math.max(diff, Math.abs((next[state] ?? 0) - (w[state] ?? 0)));
        }
        w = next;
        if (diff < 1e-12) {
            return { w, sweeps: sweep + 1, converged: true };
        }
    }
    return { w, sweeps: 200, converged: false };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { arms?: Arm[] } | null) ?? {};
    const arms: Arm[] = task.arms ?? [
        {
            name: "Arm A",
            rewards: [1.0, 0.4, 0.1],
            transitions: [
                [0.2, 0.6, 0.2],
                [0.3, 0.3, 0.4],
                [0.1, 0.2, 0.7],
            ],
        },
        {
            name: "Arm B",
            rewards: [0.8, 0.5, 0.2],
            transitions: [
                [0.4, 0.4, 0.2],
                [0.2, 0.5, 0.3],
                [0.2, 0.2, 0.6],
            ],
        },
    ];

    const maxStates = Math.max(1, ...arms.map((arm) => arm.rewards.length));
    const indices: number[][] = arms.map((arm) => arm.rewards.map(() => Number.NaN));
    const excess: number[][] = arms.map((arm) => arm.rewards.map(() => Number.NaN));

    let activeArm = -1;
    let activeState = -1;
    let lambda = Number.NaN;
    let lower = Number.NaN;
    let upper = Number.NaN;
    let sweeps = 0;
    let step = 0;

    const snapshot = (
        line: number,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const rows = 1 + 2 * arms.length;
        const cells: VisualEntity[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < maxStates; col += 1) {
                let label = "";
                let state: EntityState = "idle";
                if (row === 0) {
                    label = col < maxStates ? `s${col}` : "";
                    state = "unvisited";
                } else {
                    const armIndex = Math.floor((row - 1) / 2);
                    const kind = (row - 1) % 2;
                    const arm = arms[armIndex];
                    const size = arm?.rewards.length ?? 0;
                    if (col < size) {
                        const value = kind === 0 ? indices[armIndex]?.[col] : excess[armIndex]?.[col];
                        label = Number.isFinite(value) ? Number(value).toFixed(3) : ".";
                    } else {
                        label = "";
                    }
                    if (armIndex === activeArm && col === activeState) {
                        state = kind === 0 ? "comparing" : "active";
                    } else if (armIndex === activeArm && kind === 1 && col < size) {
                        state = "visited";
                    } else if (kind === 0 && Number.isFinite(indices[armIndex]?.[col])) {
                        state = "sorted";
                    }
                }
                cells.push({
                    id: `cell-${row}-${col}`,
                    type: "cell",
                    label,
                    value: label,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col },
                });
            }
        }
        return {
            stepNumber: step++,
            entities: cells,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                arm: activeArm >= 0 ? (arms[activeArm]?.name ?? "") : "",
                state: activeState,
                lambda: Number.isFinite(lambda) ? Number(lambda.toFixed(6)) : null,
                lower: Number.isFinite(lower) ? Number(lower.toFixed(6)) : null,
                upper: Number.isFinite(upper) ? Number(upper.toFixed(6)) : null,
                sweeps,
                indices: indices.map((row) =>
                    row.map((value) => (Number.isFinite(value) ? Number(value.toFixed(6)) : null)),
                ),
                ...meta,
            },
        };
    };

    yield snapshot(0, `Computing Gittins indices for ${arms.length} arm(s).`);

    for (let armIndex = 0; armIndex < arms.length; armIndex += 1) {
        const arm = arms[armIndex]!;
        const rewards = arm.rewards;
        const minReward = Math.min(...rewards);
        const maxReward = Math.max(...rewards);
        for (let state = 0; state < rewards.length; state += 1) {
            activeArm = armIndex;
            activeState = state;
            yield snapshot(1, `Index for ${arm.name}, state ${state}.`);

            lower = minReward;
            upper = maxReward;
            lambda = Number.NaN;
            sweeps = 0;
            yield snapshot(2, `Search interval [${lower}, ${upper}].`);

            if (upper - lower < 1e-12) {
                indices[armIndex]![state] = lower;
                yield snapshot(7, `All rewards equal, so the index is ${lower}.`);
                continue;
            }

            for (let iteration = 0; iteration < 24; iteration += 1) {
                lambda = (lower + upper) / 2;
                yield snapshot(3, `Trial index ${lambda.toFixed(6)}.`);

                const solved = solveExcess(rewards, arm.transitions, lambda);
                excess[armIndex] = solved.w;
                sweeps = solved.sweeps;
                yield snapshot(
                    4,
                    `Excess values after ${solved.sweeps} sweep(s): ${solved.w
                        .map((value) => value.toFixed(3))
                        .join(", ")}.`,
                );

                if ((solved.w[state] ?? 0) >= 0) {
                    lower = lambda;
                    yield snapshot(5, `Excess is nonnegative, so the index is at least ${lambda.toFixed(6)}.`);
                } else {
                    upper = lambda;
                    yield snapshot(6, `Excess is negative, so the index is below ${lambda.toFixed(6)}.`);
                }
            }

            const index = (lower + upper) / 2;
            indices[armIndex]![state] = index;
            excess[armIndex] = solveExcess(rewards, arm.transitions, index).w;
            yield snapshot(7, `Recorded index ${index.toFixed(6)} for ${arm.name}, state ${state}.`);
        }
    }

    activeArm = -1;
    activeState = -1;
    const ranking = arms
        .flatMap((arm, armIndex) =>
            arm.rewards.map((_reward, state) => ({
                name: `${arm.name}/s${state}`,
                index: indices[armIndex]?.[state] ?? 0,
            })),
        )
        .sort((first, second) => second.index - first.index || first.name.localeCompare(second.name));
    yield snapshot(
        8,
        `Highest index: ${ranking[0]?.name ?? "none"} at ${(ranking[0]?.index ?? 0).toFixed(4)}.`,
        { ranking: ranking.map((entry) => `${entry.name}=${entry.index.toFixed(4)}`) },
    );
}

const module: AlgorithmModule = {
    id: "gittins-index",
    name: "Gittins Index",
    category: "dynamic-programming",
    complexity: { time: "O(A * S^2 * B * K)", space: "O(A * S^2)" },
    defaultInput: {
        arms: [
            {
                name: "Arm A",
                rewards: [1.0, 0.4, 0.1],
                transitions: [
                    [0.2, 0.6, 0.2],
                    [0.3, 0.3, 0.4],
                    [0.1, 0.2, 0.7],
                ],
            },
            {
                name: "Arm B",
                rewards: [0.8, 0.5, 0.2],
                transitions: [
                    [0.4, 0.4, 0.2],
                    [0.2, 0.5, 0.3],
                    [0.2, 0.2, 0.6],
                ],
            },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "for each arm and each starting state",
        "  set lower and upper bounds to the smallest and largest reward",
        "  repeat until the interval is narrow",
        "    lambda <- midpoint of the interval",
        "    solve W(s) = r(s) - lambda + max(0, sum P(s,t) W(t)) by value iteration",
        "    if W(start) >= 0: lower <- lambda (the index is at least lambda)",
        "    else: upper <- lambda (the index is below lambda)",
        "  record the midpoint as the Gittins index",
        "report the index ranking across all states",
    ],
    education: {
        intuition:
            "An arm is worth playing if its future reward per unit of time beats every alternative. The index packages all of an arm's states into one number, the best reward rate you can guarantee by playing it and stopping at a good moment. The celebrated result is that always playing the arm with the largest index is optimal, which turns a hard scheduling problem into independent one-arm computations.",
        invariants: [
            "W is the optimal expected excess reward over the trial rate lambda.",
            "W decreases as lambda increases, so the binary search is monotone.",
            "A recorded index lies inside the reward range of its arm.",
        ],
        correctness:
            "For a fixed lambda, W(s) is the maximum of E[sum r] - lambda E[T+1] over stopping times, so W(s) >= 0 exactly when some stopping time achieves reward rate at least lambda. The supremum of those rates is the index, and binary search converges to the crossing W(s) = 0. Value iteration converges to the least fixed point of the monotone excess operator, which is the optimal stopping value.",
        complexityRationale:
            "One excess sweep costs O(S^2) for a dense transition matrix. With B binary-search steps and K sweeps each, and A * S starting states, the total is O(A S^2 B K). The transition matrices dominate storage at O(A S^2).",
        uses: [
            "Scheduling experiments in Bayesian optimization and clinical trials",
            "Choosing among projects with uncertain returns",
            "Teaching optimal stopping and index policies",
        ],
        references: [
            "Gittins, Bandit processes and dynamic allocation indices, JRSS-B 1979",
            "Gittins, Glazebrook and Weber, Multi-Armed Bandit Allocation Indices, Wiley 2011",
            "Bellman, Dynamic Programming, Princeton University Press 1957",
        ],
        workedExample:
            "A one-state arm paying reward r has index r, because the only stopping time is immediate and the ratio is r/1. A two-state arm paying 1 in the good state and 0 in the bad state, with the good state absorbing, has index 1 in the good state and an index below 1 in the bad state, reflecting the chance of reaching the absorbing reward.",
    },
};

export default module;
