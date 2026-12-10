/**
 * monte-carlo-control.ts - First-Visit Monte Carlo Control
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Monte Carlo control learns an action-value function without any model of the
 * environment. It plays complete episodes, computes the discounted return of
 * every step, and averages those returns per state-action pair. After each
 * episode the policy is improved greedily with respect to the estimates, while
 * an epsilon-greedy rule keeps every action reachable. A seeded generator makes
 * the episode stream reproducible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(episodes * steps) to collect and average the returns
 *   Space: O(states * actions) for Q plus the return lists
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per state-action pair shows its current Q value.
 *   - The pair just visited is highlighted; greedy actions are green.
 *   - Metadata records the returns, visit counts, and current policy.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const NUM_STATES = 5;
const NUM_ACTIONS = 2;
const TERMINAL_STATES = new Set([0, NUM_STATES - 1]);

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
function mulberry32(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function isTerminal(state: number): boolean {
    return TERMINAL_STATES.has(state);
}

/** One corridor step: moving off either end finishes the episode. */
function step(state: number, action: number): { next: number; reward: number } {
    const next = Math.max(0, Math.min(NUM_STATES - 1, state + (action === 0 ? -1 : 1)));
    return { next, reward: -1 };
}

function greedyAction(q: number[][], state: number): number {
    const row = q[state]!;
    return row[1]! > row[0]! ? 1 : 0;
}

/** Build the Q bars, marking the greedy actions and the pair just visited. */
function makeBars(
    q: number[][],
    policy: number[],
    current: [number, number] | null,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let state = 0; state < NUM_STATES; state += 1) {
        for (let action = 0; action < NUM_ACTIONS; action += 1) {
            const value = q[state]![action]!;
            const isCurrent = current !== null && current[0] === state && current[1] === action;
            const isGreedy = policy[state] === action;
            let visualState: EntityState = "idle";
            if (isCurrent) {
                visualState = "highlight";
            } else if (isGreedy) {
                visualState = "sorted";
            }
            entities.push({
                id: `q-${state}-${action}`,
                type: "bar",
                label: `s${state}${action === 0 ? "L" : "R"}=${value.toFixed(2)}`,
                value,
                state: visualState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { state, action, q: value },
            });
        }
    }
    return entities;
}

/** First-visit Monte Carlo control on a five-state corridor. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as { episodes?: number; gamma?: number; epsilon?: number; seed?: number } | null
    ) ?? {};
    const episodes = Math.max(1, Math.min(1000, Math.floor(task.episodes ?? 30)));
    const gamma = Math.max(0, Math.min(1, task.gamma ?? 0.9));
    const epsilon = Math.max(0, Math.min(1, task.epsilon ?? 0.1));
    const seed = Math.floor(task.seed ?? 11);
    const random = mulberry32(seed);

    const q: number[][] = Array.from({ length: NUM_STATES }, () =>
        Array.from({ length: NUM_ACTIONS }, () => 0),
    );
    const returns: number[][][] = Array.from({ length: NUM_STATES }, () =>
        Array.from({ length: NUM_ACTIONS }, () => [] as number[]),
    );
    const policy: number[] = Array.from({ length: NUM_STATES }, () => 0);

    let stepNumber = 0;

    yield {
        stepNumber: stepNumber++,
        entities: makeBars(q, policy, null),
        edges: [],
        description: `Starting Monte Carlo control on ${NUM_STATES} states with ${episodes} episodes, gamma ${gamma}, epsilon ${epsilon}, seed ${seed}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { episode: 0, gamma, epsilon, seed, visits: 0 },
    };

    for (let episode = 1; episode <= episodes; episode += 1) {
        yield {
            stepNumber: stepNumber++,
            entities: makeBars(q, policy, null),
            edges: [],
            description: `Episode ${episode} of ${episodes}: sampling a fresh trajectory.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { episode, gamma, epsilon, seed },
        };

        const startState = 1 + Math.floor(random() * (NUM_STATES - 2));
        const firstAction = Math.floor(random() * NUM_ACTIONS);
        yield {
            stepNumber: stepNumber++,
            entities: makeBars(q, policy, [startState, firstAction]),
            edges: [],
            description: `Exploring start at state ${startState} with first action ${firstAction === 0 ? "left" : "right"}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { episode, startState, firstAction },
        };

        const trajectory: Array<{ state: number; action: number; reward: number }> = [];
        let state = startState;
        let action = firstAction;
        for (let t = 0; t < 12 && !isTerminal(state); t += 1) {
            const transition = step(state, action);
            trajectory.push({ state, action, reward: transition.reward });
            yield {
                stepNumber: stepNumber++,
                entities: makeBars(q, policy, [state, action]),
                edges: [],
                description: `Step ${t + 1}: state ${state}, action ${action === 0 ? "left" : "right"}, moved to ${transition.next} with reward ${transition.reward}.`,
                codeLineNumber: 3,
                layout: "array",
                meta: { episode, state, action, next: transition.next, reward: transition.reward },
            };
            state = transition.next;
            if (isTerminal(state)) {
                break;
            }
            action =
                random() < epsilon ? Math.floor(random() * NUM_ACTIONS) : greedyAction(q, state);
        }

        const discounted: number[] = new Array(trajectory.length).fill(0);
        let running = 0;
        for (let t = trajectory.length - 1; t >= 0; t -= 1) {
            running = trajectory[t]!.reward + gamma * running;
            discounted[t] = running;
        }
        yield {
            stepNumber: stepNumber++,
            entities: makeBars(q, policy, null),
            edges: [],
            description: `Episode ${episode} finished with total discounted return ${(discounted[0] ?? 0).toFixed(3)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { episode, returns: discounted.map((value) => Number(value.toFixed(4))) },
        };

        const seen = new Set<string>();
        let updated = 0;
        for (let t = 0; t < trajectory.length; t += 1) {
            const entry = trajectory[t]!;
            const key = `${entry.state}-${entry.action}`;
            if (seen.has(key)) {
                continue;
            }
            seen.add(key);
            returns[entry.state]![entry.action]!.push(discounted[t]!);
            const list = returns[entry.state]![entry.action]!;
            q[entry.state]![entry.action] =
                list.reduce((sum, value) => sum + value, 0) / list.length;
            updated += 1;
        }
        yield {
            stepNumber: stepNumber++,
            entities: makeBars(q, policy, null),
            edges: [],
            description: `Averaged first-visit returns into ${updated} state-action pair(s).`,
            codeLineNumber: 5,
            layout: "array",
            meta: {
                episode,
                updated,
                visits: returns.map((row) => row.map((list) => list.length)),
            },
        };

        for (let s = 0; s < NUM_STATES; s += 1) {
            policy[s] = greedyAction(q, s);
        }
        yield {
            stepNumber: stepNumber++,
            entities: makeBars(q, policy, null),
            edges: [],
            description: `Improved the policy greedily: [${policy.join(", ")}].`,
            codeLineNumber: 6,
            layout: "array",
            meta: { episode, policy: [...policy] },
        };
    }

    yield {
        stepNumber,
        entities: makeBars(q, policy, null),
        edges: [],
        description: `Done after ${episodes} episodes. Final policy [${policy.join(", ")}] with Q values ${q.map((row) => `(${row.map((value) => value.toFixed(2)).join(", ")})`).join(" ")}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: {
            episodes,
            gamma,
            epsilon,
            seed,
            policy: [...policy],
            q: q.map((row) => row.map((value) => Number(value.toFixed(6)))),
            returns: returns.map((row) =>
                row.map((list) => list.map((value) => Number(value.toFixed(6)))),
            ),
        },
    };
}

/** The Monte Carlo control module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of estimating values from a model of the world, just play many episodes and remember what actually happened. A state-action pair that led to a large return gets a large value, and the policy keeps choosing the best-valued action while occasionally trying something else so no option is written off too early.",
        invariants: [
            "Q(s, a) always equals the mean of the first-visit returns recorded for that pair.",
            "The policy is greedy with respect to Q after every episode.",
            "Every state-action pair stays reachable because actions are epsilon-greedy.",
        ],
        correctness:
            "For a fixed policy the expected first-visit return is exactly its action value, and averaging independent episode returns converges to that value by the law of large numbers. Policy improvement then cannot decrease the value of the greedy policy, because it maximizes over the very actions the old policy chose among. Alternating evaluation and improvement therefore climbs toward an optimal policy in the limit of infinite exploration and many episodes.",
        complexityRationale:
            "Each episode is walked once forward to collect rewards and once backward to form returns, so the work is proportional to its length. The Q table and the return lists hold one entry per state-action pair, independent of how many episodes have been played.",
        uses: [
            "Learning to play simple board games without an environment model",
            "Robot control experiments where transitions are cheap to observe but hard to model",
            "Teaching the difference between sample-based and bootstrapped value estimates",
        ],
        references: [
            "Sutton and Barto, Reinforcement Learning: An Introduction, Chapter 5, 2018",
            "Singh and Sutton, On Convergence of Monte Carlo Control, 1996",
        ],
        workedExample:
            "In the corridor, leaving state 1 to the left ends the episode after one step with return -1, while going right needs at least two steps and returns about -1.9 at gamma 0.9. Early episodes mix the two, but the averaged return for left at state 1 settles near -1 and the greedy policy learns to leave quickly.",
    },
    id: "monte-carlo-control",
    name: "Monte Carlo Control",
    category: "ml-ai",
    complexity: { time: "O(episodes * steps)", space: "O(states * actions)" },
    defaultInput: { episodes: 30, gamma: 0.9, epsilon: 0.1, seed: 11 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize Q and the return lists to zero",
        "repeat for a fixed number of episodes",
        "choose a random start state and a random first action",
        "follow the epsilon-greedy policy and record each reward",
        "compute the discounted return backward from the last step",
        "average each first-visit return into its Q entry",
        "set the policy to the greedy action for every state",
        "done: report the final policy and Q values",
    ],
};

export default module;
