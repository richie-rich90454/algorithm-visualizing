/**
 * sparse-sampling-search.ts – Sparse Sampling for MDP Planning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Sparse sampling plans in a Markov decision process without enumerating the
 * whole state space. From a state it samples a small number of actions, and
 * for each action it samples a small number of next states. The recursion
 * repeats to a fixed horizon, and the action with the best average return is
 * chosen. Because the work depends on the horizon and the sample counts, not
 * on the size of the state space, one depth-limited lookahead costs a fixed
 * budget.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((C·B)^H) for horizon H, C action samples, B state samples
 *   Space: O(H) recursion depth
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The state being expanded is YELLOW.
 *   - Sampled next states are PINK.
 *   - The chosen root action's state turns GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The random stream is seeded, so a run is reproducible.
 *   - With deterministic transitions the estimate is exact depth-limited value.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface MdpAction {
    name: string;
    reward: number;
    next: number[];
}

interface MdpInput {
    states?: string[];
    actions?: MdpAction[][];
    start?: number;
    horizon?: number;
    branching?: number;
    actionSamples?: number;
    seed?: number;
}

const GAMMA = 1;

function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function makeBars(states: string[], marks: Map<number, EntityState> = new Map()): VisualEntity[] {
    return states.map((name, index) => ({
        id: `state-${index}`,
        type: "bar" as const,
        label: name,
        value: index,
        state: marks.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MdpInput | null) ?? {};
    const stateNames = Array.isArray(task.states) ? task.states : ["S", "A", "B", "G"];
    const actions: MdpAction[][] = Array.isArray(task.actions)
        ? task.actions
        : [
              [
                  { name: "S→A", reward: 0, next: [1] },
                  { name: "S→B", reward: 1, next: [2] },
              ],
              [
                  { name: "A→G", reward: 2, next: [3] },
                  { name: "A→A", reward: 0, next: [1] },
              ],
              [{ name: "B→G", reward: 5, next: [3] }],
              [],
          ];
    const start = Number.isInteger(task.start) ? (task.start as number) : 0;
    const horizon =
        Number.isInteger(task.horizon) && (task.horizon as number) > 0
            ? (task.horizon as number)
            : 3;
    const branching =
        Number.isInteger(task.branching) && (task.branching as number) > 0
            ? (task.branching as number)
            : 1;
    const actionSamples =
        Number.isInteger(task.actionSamples) && (task.actionSamples as number) > 0
            ? (task.actionSamples as number)
            : 2;
    const rng = mulberry32(Number.isInteger(task.seed) ? (task.seed as number) : 7);

    let step = 0;
    let leaves = 0;
    // shortcut: fixed sample budget bounds the exponential lookahead; raise it for deeper planning.
    const SAMPLE_BUDGET = 4000;
    let capped = false;

    const frame = (
        marks: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(stateNames, marks),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { horizon, branching, actionSamples, leaves, ...extra },
    });

    yield frame(
        new Map(),
        `Sparse sampling from state ${stateNames[start] ?? start} with horizon ${horizon}.`,
        0,
    );

    function* sample(
        state: number,
        depth: number,
    ): Generator<VisualFrame, { value: number; action: number }, unknown> {
        if (leaves >= SAMPLE_BUDGET) {
            capped = true;
            yield frame(
                new Map([[state, "error"]]),
                `Sample budget exhausted at ${stateNames[state] ?? state}: this branch is undecided and returns 0.`,
                1,
                { depth, state, value: 0, capped: true },
            );
            return { value: 0, action: -1 };
        }
        const options = actions[state] ?? [];
        if (depth === 0 || options.length === 0) {
            leaves += 1;
            yield frame(
                new Map([[state, "highlight"]]),
                depth === 0
                    ? `Depth 0: return 0 from ${stateNames[state] ?? state}.`
                    : `${stateNames[state] ?? state} is terminal: return 0.`,
                1,
                { depth, state, value: 0 },
            );
            return { value: 0, action: -1 };
        }

        const pool = options.map((_, index) => index);
        const chosen: number[] = [];
        const target = Math.min(actionSamples, options.length);
        while (chosen.length < target) {
            const pick = Math.floor(rng() * pool.length);
            chosen.push(pool.splice(pick, 1)[0] as number);
        }

        let bestValue = -Infinity;
        let bestAction = -1;
        for (const actionIndex of chosen) {
            const action = options[actionIndex] as MdpAction;
            yield frame(
                new Map([[state, "comparing"]]),
                `At depth ${depth}, state ${stateNames[state] ?? state}: evaluate action "${action.name}".`,
                2,
                { depth, state, action: action.name },
            );

            let total = 0;
            const sampled: number[] = [];
            for (let b = 0; b < branching; b += 1) {
                const next = action.next[Math.floor(rng() * action.next.length)] ?? state;
                const child = yield* sample(next, depth - 1);
                const sampleValue = action.reward + GAMMA * child.value;
                total += sampleValue;
                sampled.push(next);
                yield frame(
                    new Map([
                        [state, "comparing"],
                        [next, "highlight"],
                    ]),
                    `Sample ${b + 1}/${branching}: ${stateNames[state] ?? state} → ${stateNames[next] ?? next}, return ${sampleValue}.`,
                    4,
                    { depth, state, action: action.name, next, sampleValue },
                );
            }

            const q = total / branching;
            yield frame(
                new Map([[state, "comparing"]]),
                `Average ${branching} sample(s) for "${action.name}": Q = ${q.toFixed(3)}.`,
                3,
                { depth, state, action: action.name, q, samples: sampled },
            );

            if (q > bestValue) {
                bestValue = q;
                bestAction = actionIndex;
            }
        }

        yield frame(
            new Map([[state, bestAction >= 0 ? "sorted" : "idle"]]),
            `Choose ${bestAction >= 0 ? `"${(options[bestAction] as MdpAction).name}"` : "no action"} with value ${bestValue.toFixed(3)}.`,
            5,
            {
                depth,
                state,
                bestValue,
                bestAction: bestAction >= 0 ? (options[bestAction] as MdpAction).name : "none",
            },
        );
        return { value: bestValue, action: bestAction };
    }

    const result = yield* sample(start, horizon);
    const actionName =
        result.action >= 0 ? ((actions[start] ?? [])[result.action] as MdpAction).name : "none";
    yield frame(
        new Map([[start, capped ? "error" : "sorted"]]),
        capped
            ? `Done: sample budget exhausted after ${leaves} leaf/leaves, so the root action "${actionName}" (value ${result.value.toFixed(3)}) is undecided.`
            : `Done: root action "${actionName}" has estimated value ${result.value.toFixed(3)}.`,
        6,
        { bestAction: actionName, bestValue: result.value, leaves, undecided: capped },
    );
}

const module: AlgorithmModule = {
    id: "sparse-sampling-search",
    name: "Sparse Sampling Search",
    category: "searching",
    complexity: { time: "O((C·B)^H)", space: "O(H)" },
    defaultInput: {
        states: ["S", "A", "B", "G"],
        actions: [
            [
                { name: "S→A", reward: 0, next: [1] },
                { name: "S→B", reward: 1, next: [2] },
            ],
            [
                { name: "A→G", reward: 2, next: [3] },
                { name: "A→A", reward: 0, next: [1] },
            ],
            [{ name: "B→G", reward: 5, next: [3] }],
            [],
        ],
        start: 0,
        horizon: 3,
        branching: 1,
        actionSamples: 2,
        seed: 7,
    },
    visualType: "array",
    run,
    pseudocode: [
        "given an MDP, start state s0, horizon H, branching B, action samples C",
        "sample(s, depth): if depth = 0, return 0",
        "for each sampled action a of s (up to C):",
        "   estimate Q(s,a) by averaging B sampled next states",
        "   for each sample: value ← reward + γ · sample(next, depth−1)",
        "choose the action with the maximum estimated Q",
        "done: return the best value and action at the root",
    ],
    education: {
        intuition:
            "A full lookahead tree grows exponentially with the horizon. Sparse sampling keeps the tree shallow in practice by fixing how many actions and next states are examined at each node. The average return over those samples estimates the action value, and the best action is the one with the largest estimate.",
        invariants: [
            "The recursion depth never exceeds the horizon.",
            "Every action value is an average of exactly B sampled returns.",
            "The chosen action has the largest estimated value among the sampled actions.",
        ],
        correctness:
            "With deterministic transitions and all actions sampled, each estimate equals the exact depth-limited value defined by V(s, 0) = 0 and V(s, h) = max over actions of reward + γ·V(next, h−1). With sampling, the estimate is the sample average of that same quantity, so it is an unbiased estimate whose accuracy improves with B and C. The returned action maximizes the estimate at the root.",
        complexityRationale:
            "At each level the recursion branches into at most C actions and B next states, so the tree has O((C·B)^H) nodes. The recursion stack is the only auxiliary storage besides the frames, giving O(H) working space.",
        uses: [
            "Planning in large MDPs where the state space cannot be enumerated",
            "Monte Carlo lookahead in games and robotics",
            "A baseline for MCTS and other sample-based planners",
        ],
        references: [
            "Kearns, M., Mansour, Y., Ng, A. Y., A Sparse Sampling Algorithm for Near-Optimal Planning in Large Markov Decision Processes, Machine Learning 49 (2002)",
            "Sutton, R. S. and Barto, A. G., Reinforcement Learning: An Introduction, MIT Press",
        ],
        workedExample:
            "From S with horizon 3 and deterministic transitions, action S→B earns 1 and then 5 at B, while S→A earns 0 and then 2 at A. The estimates are 6 and 2, so sparse sampling chooses S→B.",
    },
};

export default module;
