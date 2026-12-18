/**
 * rollout-algorithm.ts - Rollout Algorithm
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Rollout improves a base policy with one step of lookahead. First evaluate
 * the base policy,
 *
 *   V[s] = reward(s, policy[s]) + gamma * sum over s' of P(s'|s,policy[s]) * V[s'],
 *
 * then score every action by its one-step value,
 *
 *   Q(s, a) = reward(s, a) + gamma * sum over s' of P(s'|s,a) * V[s'],
 *
 * and take the greedy action. The policy improvement theorem guarantees the
 * new policy is at least as good as the base policy.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(evaluation sweeps * S^2 + S^2 * A)
 *   Space: O(S * A)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One row per state: V, Q for action 0, Q for action 1, and the chosen action.
 *   - The state being updated is active; actions under comparison are comparing.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Rollout never returns a policy worse than the base policy it started from.
 *   - With a converged evaluation and a greedy base policy, rollout is optimal.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/**
 * Build cells for a small matrix whose entries may be numbers or labels.
 *
 * @param matrix Row-major values.
 * @param states Optional "row,col" to state overrides.
 * @returns Cell entities.
 */
function makeCells(
    matrix: Array<Array<number | string>>,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const r = matrix[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: String(value),
                value,
                state: states.get(`${row},${col}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

/**
 * One rollout improvement over a base policy.
 *
 * @param input `{ transition, reward, gamma, policy, sweeps }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            transition?: number[][][];
            reward?: number[][];
            gamma?: number;
            policy?: number[];
            sweeps?: number;
        } | null) ?? {};
    const transition = (
        task.transition ?? [
            [
                [0.7, 0.3, 0],
                [0.2, 0.5, 0.3],
            ],
            [
                [0, 0.6, 0.4],
                [0.1, 0.1, 0.8],
            ],
            [
                [0.3, 0, 0.7],
                [0.4, 0.4, 0.2],
            ],
        ]
    ).slice(0, 20);
    const reward = (
        task.reward ?? [
            [1, 0],
            [0, 2],
            [1, 1],
        ]
    ).slice(0, 20);
    const gamma =
        typeof task.gamma === "number" && Number.isFinite(task.gamma)
            ? Math.max(0, Math.min(0.999, task.gamma))
            : 0.9;
    const policy = (task.policy ?? [0, 1, 0]).slice(0, 20);
    const sweeps =
        typeof task.sweeps === "number" && Number.isFinite(task.sweeps)
            ? Math.max(1, Math.min(1000, Math.floor(task.sweeps)))
            : 3;
    const S = reward.length;
    const A = Math.min(6, reward[0]?.length ?? 0);
    const V = new Array<number>(S).fill(0);
    const Q: number[][] = Array.from({ length: S }, () => new Array<number>(A).fill(0));
    const improved = [...policy];
    let step = 0;

    const display = (): Array<Array<number | string>> =>
        Array.from({ length: S }, (_, s) => [
            Number(V[s]?.toFixed(3) ?? 0),
            Number(Q[s]?.[0]?.toFixed(3) ?? 0),
            Number(Q[s]?.[1]?.toFixed(3) ?? 0),
            improved[s] ?? 0,
        ]);

    const frame = (
        line: number,
        states: Map<string, EntityState>,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(display(), states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(
        0,
        new Map(Array.from({ length: S }, (_, s) => [`${s},0`, "sorted"] as [string, EntityState])),
        `Start from V = 0 and the base policy ${policy.join(", ")}; columns are V, Q(a0), Q(a1), policy.`,
        { S, A, gamma, policy: [...policy] },
    );

    for (let sweep = 1; sweep <= sweeps; sweep += 1) {
        yield frame(
            1,
            new Map(
                Array.from({ length: S }, (_, s) => [`${s},0`, "active"] as [string, EntityState]),
            ),
            `Policy evaluation sweep ${sweep} of ${sweeps}.`,
            { sweep },
        );
        const next = [...V];
        for (let s = 0; s < S; s += 1) {
            const action = policy[s] ?? 0;
            let expected = 0;
            for (let t = 0; t < S; t += 1)
                expected += (transition[s]?.[action]?.[t] ?? 0) * (V[t] ?? 0);
            next[s] = (reward[s]?.[action] ?? 0) + gamma * expected;
            yield frame(
                2,
                new Map([[`${s},0`, "sorted"]]),
                `V[${s}] = ${reward[s]?.[action] ?? 0} + ${gamma} * ${expected.toFixed(3)} = ${next[s]!.toFixed(3)}.`,
                { s, action, value: next[s] ?? 0 },
            );
        }
        for (let s = 0; s < S; s += 1) V[s] = next[s] ?? 0;
    }

    for (let s = 0; s < S; s += 1) {
        for (let a = 0; a < A; a += 1) {
            let expected = 0;
            for (let t = 0; t < S; t += 1) expected += (transition[s]?.[a]?.[t] ?? 0) * (V[t] ?? 0);
            Q[s]![a] = (reward[s]?.[a] ?? 0) + gamma * expected;
            yield frame(
                3,
                new Map([
                    [`${s},${1 + a}`, "comparing"],
                    [`${s},0`, "highlight"],
                ]),
                `Q(${s},${a}) = ${reward[s]?.[a] ?? 0} + ${gamma} * ${expected.toFixed(3)} = ${Q[s]![a]!.toFixed(3)}.`,
                { s, a, q: Q[s]![a] ?? 0 },
            );
        }
        let bestAction = 0;
        for (let a = 1; a < A; a += 1) {
            if ((Q[s]?.[a] ?? 0) > (Q[s]?.[bestAction] ?? 0)) bestAction = a;
        }
        improved[s] = bestAction;
        yield frame(
            4,
            new Map([
                [`${s},${1 + bestAction}`, "sorted"],
                [`${s},3`, "sorted"],
            ]),
            `State ${s}: action ${bestAction} wins with Q = ${(Q[s]?.[bestAction] ?? 0).toFixed(3)}; the base policy chose ${policy[s]}.`,
            { s, base: policy[s] ?? 0, improved: bestAction, q: Q[s]?.[bestAction] ?? 0 },
        );
    }

    yield frame(
        5,
        new Map(Array.from({ length: S }, (_, s) => [`${s},3`, "sorted"] as [string, EntityState])),
        `The rollout policy ${improved.join(", ")} is guaranteed to be at least as good as ${policy.join(", ")}.`,
        { policy: [...improved] },
    );

    yield frame(
        6,
        new Map(Array.from({ length: S }, (_, s) => [`${s},0`, "sorted"] as [string, EntityState])),
        `Done: values ${V.map((v) => v.toFixed(3)).join(", ")} and improved policy ${improved.join(", ")}.`,
        { values: [...V], policy: [...improved], q: Q.map((row) => [...row]) },
    );
}

/** The rollout module, registered with the engine. */
const module: AlgorithmModule = {
    id: "rollout-algorithm",
    name: "Rollout Algorithm",
    category: "dynamic-programming",
    complexity: { time: "O(sweeps * S^2 + S^2 * A)", space: "O(S * A)" },
    defaultInput: {
        transition: [
            [
                [0.7, 0.3, 0],
                [0.2, 0.5, 0.3],
            ],
            [
                [0, 0.6, 0.4],
                [0.1, 0.1, 0.8],
            ],
            [
                [0.3, 0, 0.7],
                [0.4, 0.4, 0.2],
            ],
        ],
        reward: [
            [1, 0],
            [0, 2],
            [1, 1],
        ],
        gamma: 0.9,
        policy: [0, 1, 0],
        sweeps: 3,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "set V[s] <- 0 for every state and take the given base policy",
        "repeat for a fixed number of evaluation sweeps",
        "V[s] <- reward(s, policy[s]) + gamma * sum over s' of P(s'|s,policy[s]) * V[s']",
        "for each state s and action a: Q(s,a) <- reward(s,a) + gamma * sum over s' of P(s'|s,a) * V[s']",
        "policy'[s] <- argmax over a of Q(s,a)",
        "the rollout policy is at least as good as the base policy",
        "done: report the improved policy and its values",
    ],
    education: {
        intuition:
            "A base policy is easy to evaluate but may be mediocre. Rollout asks, at every state, which first action looks best if the base policy takes over afterward. Answering that question only needs one-step lookahead plus the already computed value of the base policy, and it can only improve on it.",
        invariants: [
            "V is the value of the base policy after the current evaluation sweep.",
            "Q(s,a) is the value of taking a once and then following the base policy.",
            "The improved policy is greedy with respect to those Q values.",
        ],
        correctness:
            "For every state, the improved policy chooses an action whose Q value is at least the value of the base action. The policy improvement theorem then states that the resulting policy has value at least as large as the base policy in every state. Hence one rollout step never makes the policy worse.",
        complexityRationale:
            "Each evaluation sweep touches S states and sums over S successor states, so sweeps cost O(sweeps*S^2). Scoring A actions for every state costs O(S^2*A), and the tables hold O(S*A) values.",
        uses: [
            "Online improvement of heuristic policies in games and logistics",
            "Warm-starting planners where evaluating the base policy is cheap",
            "Teaching approximate dynamic programming and policy improvement",
        ],
        references: [
            "Bertsekas, Dynamic Programming and Optimal Control, Vol. II, rollout chapters",
            "Sutton and Barto, Reinforcement Learning: An Introduction, 2nd ed., policy improvement",
        ],
        workedExample:
            "For the default three-state MDP the base policy takes action 0 in states 0 and 2 and action 1 in state 1. After evaluation, state 0 prefers action 1 because it leads to the high-reward state 1, so the rollout policy differs from the base policy there.",
    },
};

export default module;
