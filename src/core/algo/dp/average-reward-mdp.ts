/**
 * average-reward-mdp.ts - Average-Reward MDP (Relative Value Iteration)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An average-reward Markov decision process maximizes the long-run reward per
 * step rather than a discounted total. Relative value iteration computes the
 * Bellman optimum for this objective:
 *
 *   Q(s, a) = R(s, a) + sum over s' of P(s' | s, a) * V(s')
 *   newV(s) = max over a of Q(s, a)
 *   g       = newV(s0) - V(s0)
 *   V       = newV - newV(s0)
 *
 * Subtracting the reference value keeps V bounded: V becomes the *bias*, the
 * relative advantage of starting in each state, while g estimates the optimal
 * average reward (gain). The span of the Bellman update shrinks each round on
 * a unichain MDP, so the iteration converges.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k * S^2 * A) - k iterations over S states and A actions
 *   Space: O(S)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The state being evaluated is YELLOW (comparing).
 *   - The greedy action is BLUE (active).
 *   - The gain estimate is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The gain is independent of the initial value vector.
 *   - The bias is defined only up to an additive constant; normalization pins it.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ActionModel {
    from: number;
    name: string;
    to: Array<[number, number]>;
    reward: number;
}

function makeCells(labels: string[], states: Map<string, EntityState> = new Map()): VisualEntity[] {
    return labels.map((label, index) => ({
        id: index === labels.length - 1 ? "gain" : `state-${index}`,
        type: "cell" as const,
        label,
        value: index,
        state: states.get(index === labels.length - 1 ? "gain" : `state-${index}`) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { states?: number; start?: number; actions?: ActionModel[] } | null) ?? {};
    const states = Math.max(1, Math.min(6, Math.floor(task.states ?? 3)));
    const start = Math.min(states - 1, Math.max(0, Math.floor(task.start ?? 0)));
    const actions: ActionModel[] = task.actions ?? [
        {
            from: 0,
            name: "go",
            to: [
                [1, 0.9],
                [0, 0.1],
            ],
            reward: 0,
        },
        { from: 0, name: "wait", to: [[0, 1]], reward: 0.1 },
        {
            from: 1,
            name: "go",
            to: [
                [2, 0.9],
                [1, 0.1],
            ],
            reward: 0,
        },
        { from: 1, name: "wait", to: [[1, 1]], reward: 0.2 },
        {
            from: 2,
            name: "go",
            to: [
                [0, 0.9],
                [2, 0.1],
            ],
            reward: 2,
        },
        { from: 2, name: "wait", to: [[2, 1]], reward: 0.15 },
    ];
    const byState: ActionModel[][] = Array.from({ length: states }, () => []);
    for (const action of actions) {
        if (action.from >= 0 && action.from < states) byState[action.from]?.push(action);
    }

    let V = new Array<number>(states).fill(0);
    const policy = new Array<number>(states).fill(0);
    let gain = 0;
    let step = 0;

    const labels = (values: number[], currentGain: number): string[] => [
        ...values.map((value, s) => `s${s}=${value.toFixed(2)} a${policy[s] ?? 0}`),
        `g=${currentGain.toFixed(3)}`,
    ];

    yield {
        stepNumber: step,
        entities: makeCells(labels(V, gain)),
        edges: [],
        description: `Average-reward MDP with ${states} states and ${actions.length} actions; reference state s${start}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { states, start },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(labels(V, gain)),
        edges: [],
        description: "Initialize every value to zero; the bias is defined up to a constant.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { iteration: 0 },
    };
    step += 1;

    const maxIterations = 200;
    const epsilon = 1e-10;
    for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
        const q: number[][] = [];
        const newV = new Array<number>(states).fill(Number.NEGATIVE_INFINITY);
        for (let s = 0; s < states; s += 1) {
            const row: number[] = [];
            const options = byState[s] ?? [];
            for (let a = 0; a < options.length; a += 1) {
                const action = options[a];
                if (!action) continue;
                let expected = 0;
                for (const [next, probability] of action.to) {
                    expected += probability * (V[next] ?? 0);
                }
                const value = action.reward + expected;
                row.push(value);
                if (value > (newV[s] ?? Number.NEGATIVE_INFINITY)) {
                    newV[s] = value;
                    policy[s] = a;
                }
            }
            q.push(row);
            // A state with no outgoing action keeps its value instead of -Infinity,
            // which would turn normalization into NaN.
            if (!Number.isFinite(newV[s])) newV[s] = V[s] ?? 0;
        }

        yield {
            stepNumber: step,
            entities: makeCells(
                labels(newV, gain),
                new Map<string, EntityState>([["state-0", "comparing"]]),
            ),
            edges: [],
            description: `Iteration ${iteration}: evaluate Q(s, a) = R + P V for every state-action pair.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { iteration, q: q.map((row) => row.map((value) => Number(value.toFixed(4)))) },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(
                labels(newV, gain),
                new Map<string, EntityState>(
                    newV.map((_, s) => [`state-${s}`, "active"] as [string, EntityState]),
                ),
            ),
            edges: [],
            description: `Greedy policy: ${policy.map((a, s) => `s${s}->a${a}`).join(", ")}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { iteration, policy: [...policy] },
        };
        step += 1;

        const nextGain = (newV[start] ?? 0) - (V[start] ?? 0);
        yield {
            stepNumber: step,
            entities: makeCells(
                labels(newV, nextGain),
                new Map<string, EntityState>([["gain", "sorted"]]),
            ),
            edges: [],
            description: `Gain estimate g = newV[s${start}] - V[s${start}] = ${nextGain.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { iteration, gain: nextGain },
        };
        step += 1;

        const delta = newV.map((value, s) => value - (V[s] ?? 0));
        const span = Math.max(...delta) - Math.min(...delta);
        const shift = newV[start] ?? 0;
        V = newV.map((value) => value - shift);
        gain = nextGain;

        yield {
            stepNumber: step,
            entities: makeCells(
                labels(V, gain),
                new Map<string, EntityState>([["gain", "sorted"]]),
            ),
            edges: [],
            description: `Normalize by subtracting ${shift.toFixed(4)}; span of the update is ${span.toExponential(2)}.`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { iteration, span, values: [...V] },
        };
        step += 1;

        if (span < epsilon) break;
    }

    yield {
        stepNumber: step,
        entities: makeCells(
            labels(V, gain),
            new Map<string, EntityState>([
                ["gain", "sorted"],
                ...V.map((_, s) => [`state-${s}`, "sorted"] as [string, EntityState]),
            ]),
        ),
        edges: [],
        description: `Optimal average reward g = ${gain.toFixed(4)} with greedy policy ${policy.map((a, s) => `s${s}->a${a}`).join(", ")}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { gain, values: [...V], policy: [...policy] },
    };
}

const module: AlgorithmModule = {
    id: "average-reward-mdp",
    name: "Average-Reward MDP",
    category: "dynamic-programming",
    complexity: { time: "O(k\u00b7S\u00b2\u00b7A)", space: "O(S)" },
    defaultInput: {
        states: 3,
        start: 0,
        actions: [
            {
                from: 0,
                name: "go",
                to: [
                    [1, 0.9],
                    [0, 0.1],
                ],
                reward: 0,
            },
            { from: 0, name: "wait", to: [[0, 1]], reward: 0.1 },
            {
                from: 1,
                name: "go",
                to: [
                    [2, 0.9],
                    [1, 0.1],
                ],
                reward: 0,
            },
            { from: 1, name: "wait", to: [[1, 1]], reward: 0.2 },
            {
                from: 2,
                name: "go",
                to: [
                    [0, 0.9],
                    [2, 0.1],
                ],
                reward: 2,
            },
            { from: 2, name: "wait", to: [[2, 1]], reward: 0.15 },
        ],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize V[s] <- 0 for every state and choose a reference state s0",
        "repeat until the span of the Bellman update is below a tolerance",
        "for each state and action compute Q(s,a) <- R(s,a) + sum P(s'|s,a) V[s']",
        "set newV[s] <- max over actions of Q(s,a) and record the greedy action",
        "estimate the gain g <- newV[s0] - V[s0]",
        "normalize V <- newV - newV[s0] to keep the values bounded",
        "done: g is the optimal average reward and V is the bias",
    ],
    education: {
        intuition:
            "In an average-reward MDP the score is reward per step over a long run, not a discounted sum. The optimal value function splits into a gain g, the best long-run rate, and a bias V that says how much better it is to start in one state than another. Relative value iteration applies the Bellman operator and then subtracts a reference value every round, keeping the numbers bounded while the gain estimate settles.",
        invariants: [
            "Adding a constant to V leaves every action's Q values shifted by the same constant, so the greedy policy is unchanged.",
            "After normalization V[s0] equals zero, which pins the otherwise free additive constant.",
            "The gain estimate is the reward rate of the current greedy policy once the iteration converges.",
        ],
        correctness:
            "For a unichain MDP the average-reward Bellman operator is a span contraction: the difference between its largest and smallest entries shrinks geometrically. Its fixed point satisfies g + V(s) = max over actions of R(s, a) + sum P(s'|s, a) V(s') for every state. Any policy satisfies this equation with a gain no larger than the fixed-point g, so g is the optimal average reward and V is a corresponding bias. Normalization changes V by a constant only, so the fixed point is preserved.",
        complexityRationale:
            "Each iteration evaluates every action from every state, touching each transition once, for O(S^2 A) work; k iterations give O(k S^2 A). Storing the values, policy, and one action table uses O(S + S A) space.",
        uses: [
            "Throughput maximization in queueing and service systems",
            "Long-run revenue management and dynamic pricing",
            "Infinite-horizon control where discounting would bias the objective",
        ],
        references: [
            "Puterman, Markov Decision Processes: Discrete Stochastic Dynamic Programming, 1994",
            "Bertsekas, Dynamic Programming and Optimal Control, Volume 2, 2012",
        ],
        workedExample:
            "In the default three-state process the cycle 0 -> 1 -> 2 -> 0 earns 0, 0, then 2, so the long-run rate is 2/3. Waiting pays at most 0.2 per step, so the cycle is optimal. The bias values order the states by how far they are from collecting the reward.",
    },
};

export default module;
