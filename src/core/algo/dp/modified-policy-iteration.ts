/**
 * modified-policy-iteration.ts - Modified Policy Iteration
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Solves a finite discounted Markov decision process. Policy iteration
 * alternates exact policy evaluation with a greedy improvement, while value
 * iteration does one backup at a time. Modified policy iteration sits between
 * them: it evaluates the current policy by only k sweeps of Bellman backups,
 * then improves greedily. A few sweeps usually capture most of the value of a
 * policy, so the method converges in far fewer improvement rounds than plain
 * value iteration while avoiding the cost of an exact linear solve.
 *
 *   evaluate:  V[s] <- sum_{s'} P(s' | s, pi[s]) ( r(s') + gamma V[s'] )
 *   improve:   pi[s] <- argmax_a sum_{s'} P(s' | s, a) ( r(s') + gamma V[s'] )
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * (k + 1) * S * A)
 *   Space: O(S)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows the value of every state as a cell.
 *   - Row 1 shows the greedy action of every state.
 *   - The state being updated is YELLOW (comparing); terminal states are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - With k equal to infinity the method is exact policy iteration.
 *   - With k = 1 and one improvement per sweep it is value iteration.
 *   - The policy only changes when a strictly better action exists, so the
 *     loop is deterministic.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const STATES = 5;
const TERMINAL_REWARD = [-1, 0, 0, 0, 1];
const GAMMA = 0.9;
const SWEEPS = 8;
const ITERATIONS = 30;
const ACTIONS = ["left", "right"] as const;

function transitions(state: number, action: number): Array<[number, number]> {
    if (state === 0 || state === STATES - 1) return [[state, 1]];
    const intended = state + (action === 1 ? 1 : -1);
    if (intended < 0 || intended > STATES - 1) return [[state, 1]];
    return [
        [intended, 0.8],
        [state, 0.2],
    ];
}

function expected(state: number, action: number, values: number[]): number {
    let total = 0;
    for (const [next, probability] of transitions(state, action)) {
        total += probability * ((TERMINAL_REWARD[next] ?? 0) + GAMMA * (values[next] ?? 0));
    }
    return total;
}

function cell(row: number, col: number, label: string, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

/**
 * The modified policy iteration generator.
 *
 * @param input `{ sweeps, iterations }` - optional evaluation depth and cap.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sweeps?: number; iterations?: number } | null) ?? {};
    const sweeps = Math.max(1, Math.min(Math.floor(task.sweeps ?? SWEEPS), 8));
    const iterations = Math.max(1, Math.min(Math.floor(task.iterations ?? ITERATIONS), 25));

    const values = new Array<number>(STATES).fill(0);
    values[0] = TERMINAL_REWARD[0] as number;
    values[STATES - 1] = TERMINAL_REWARD[STATES - 1] as number;
    const policy = new Array<number>(STATES).fill(1);
    let step = 0;

    const frame = (
        line: number,
        description: string,
        meta: Record<string, MetaValue> = {},
        active = -1,
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let s = 0; s < STATES; s += 1) {
            const terminal = s === 0 || s === STATES - 1;
            entities.push(cell(0, s, `${s}: ${(values[s] ?? 0).toFixed(3)}`, active === s ? "comparing" : terminal ? "sorted" : "idle"));
            entities.push(cell(1, s, terminal ? "-" : ACTIONS[policy[s] ?? 0] === "right" ? "\u2192" : "\u2190", active === s ? "comparing" : "unvisited"));
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta,
        };
    };

    yield frame(0, "Set the terminal values to their rewards, zero elsewhere, and every action to right.", {
        values: [...values],
        policy: [...policy],
    });

    let stable = false;
    let iteration = 0;
    while (!stable && iteration < iterations) {
        let maxChange = 0;
        for (let sweep = 0; sweep < sweeps; sweep += 1) {
            maxChange = 0;
            for (let s = 1; s < STATES - 1; s += 1) {
                const before = values[s] ?? 0;
                values[s] = expected(s, policy[s] ?? 0, values);
                maxChange = Math.max(maxChange, Math.abs((values[s] ?? 0) - before));
            }
            yield frame(1, `Iteration ${iteration}, sweep ${sweep + 1}: evaluate the current policy by Bellman backups.`, {
                iteration,
                sweep: sweep + 1,
                values: [...values],
                maxChange,
            });
        }

        let changed = false;
        for (let s = 1; s < STATES - 1; s += 1) {
            const current = policy[s] ?? 0;
            const qLeft = expected(s, 0, values);
            const qRight = expected(s, 1, values);
            const best = qRight > qLeft ? 1 : 0;
            if (best !== current) changed = true;
            policy[s] = best;
            yield frame(2, `Improve state ${s}: q(left) = ${qLeft.toFixed(4)}, q(right) = ${qRight.toFixed(4)}.`, {
                state: s,
                qLeft,
                qRight,
                policy: [...policy],
            }, s);
        }

        stable = !changed && maxChange < 1e-7;
        iteration += 1;
        yield frame(3, stable ? "The policy and values stopped changing, so stop." : "The policy or values still change, so evaluate again.", {
            iteration,
            stable,
            maxChange,
            policy: [...policy],
        });
    }

    yield frame(4, `Done after ${iteration} iterations: values ${values.map((v) => v.toFixed(3)).join(", ")}.`, {
        answer: [...values],
        policy: [...policy],
        iterations: iteration,
    });
}

const module: AlgorithmModule = {
    id: "modified-policy-iteration",
    name: "Modified Policy Iteration",
    category: "dynamic-programming",
    complexity: { time: "O(iterations * k * S * A)", space: "O(S)" },
    defaultInput: { sweeps: SWEEPS, iterations: ITERATIONS },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize V[s] <- 0 and pi[s] <- right for every state",
        "evaluate: repeat k sweeps of V[s] <- sum P(s'|s,pi[s]) (r(s') + gamma V[s'])",
        "improve: pi[s] <- argmax over a of sum P(s'|s,a) (r(s') + gamma V[s'])",
        "if the policy and values stopped changing, stop",
        "done: return the values V and the greedy policy pi",
    ],
    education: {
        intuition:
            "The value of a policy is the fixed point of its Bellman equation. Solving that equation exactly is expensive, but a few backups already move the values close to it. Modified policy iteration exploits this: evaluate partially, improve immediately, and repeat. Each improvement makes the policy at least as good, so the sequence of policies climbs until no action changes.",
        invariants: [
            "Terminal values stay equal to their rewards.",
            "After an improvement round, pi[s] maximizes the action value at the current V.",
            "The policy only changes when the new action is strictly better, so ties keep the old action.",
            "Each evaluation sweep is a contraction with factor gamma in the sup norm.",
        ],
        correctness:
            "Policy improvement is monotone: if pi' is greedy with respect to V_pi, then V_pi' >= V_pi by the policy improvement theorem. Partial evaluation only makes V an approximation, but the greedy step is still taken with respect to a well-defined value estimate, and the loop stops only when the policy is stable and the values have stopped moving. For a finite discounted MDP with gamma < 1 the Bellman operator is a gamma-contraction, so the limit is the fixed point of the stable policy, and that policy is optimal because it is greedy for its own values.",
        complexityRationale:
            "Each sweep updates S states, and each update sums over the at most A actions and their successors, giving O(S A) per sweep. There are k sweeps plus one improvement per iteration, so an iteration costs O((k + 1) S A). Only the value and policy arrays are stored, which is O(S).",
        uses: [
            "Planning in grid worlds and robot navigation MDPs",
            "Speech and language models with large hidden state spaces",
            "Reinforcement learning where exact evaluation is too expensive",
            "Teaching the policy-iteration family of algorithms",
        ],
        references: [
            "Puterman, M. L. and Shin, M. C., 'Modified policy iteration algorithms for discounted Markov decision problems', Management Science 24(11), 1978",
            "Sutton, R. S. and Barto, A. G., Reinforcement Learning: An Introduction, MIT Press, 2018",
            "Bellman, R., Dynamic Programming, Princeton University Press, 1957",
        ],
        workedExample:
            "Start with V = 0 everywhere and the policy right. One sweep gives state 3 the value 0.8 * (1 + 0.9 * 0) + 0.2 * (0 + 0.9 * 0) = 0.8, state 2 the value 0.8 * (0 + 0.9 * 0.8) = 0.576, and so on. The improvement step then compares q(left) and q(right) using these numbers; near the goal the right action wins, while near the left terminal the left action wins once its negative reward is visible.",
    },
};

export default module;
