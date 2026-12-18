/**
 * mean-field-game-stationary.ts - Stationary mean-field game equilibrium
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A mean-field game describes many small agents whose reward depends on the
 * population distribution m. An equilibrium is a pair (V, m) such that
 *
 *   V(s) = max_a [ r(s, a, m) + gamma * sum_s' P(s' | s, a) V(s') ]
 *   m     = (1 - gamma) mu0 + gamma * P_pi^T m,
 *
 * where pi is greedy with respect to V. The first equation is the agent's
 * dynamic program (the Hamilton-Jacobi-Bellman equation) and the second is
 * the population flow (the Fokker-Planck equation in discrete form).
 *
 * The module alternates: solve V for the current m, take the greedy policy,
 * recompute the discounted occupation measure, and damp the update of m.
 * Congestion is modeled by r(s, a, m) = reward[s][a] - congestion[s] m(s).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations * (|S|^2 |A| + |S|^3))
 *   Space: O(|S|^2 + |S| |A|)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - State nodes show V and m and are YELLOW while the outer loop runs.
 *   - Edges for the greedy action are GREEN (path); other actions are IDLE.
 *   - The final equilibrium nodes and policy edges are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The occupation update is a contraction with factor gamma < 1.
 *   - A fixed point is a Nash equilibrium of the population game.
 *   - The outer damping prevents oscillation between two nearby policies.
 */

import type {
    AlgorithmModule,
    EntityState,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

interface MeanFieldInput {
    states?: string[];
    actions?: number[][];
    transitions?: number[][][];
    reward?: number[][];
    congestion?: number[];
    discount?: number;
    initial?: number[];
}

const EPS = 1e-12;
const MAX_OUTER = 30;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MeanFieldInput | null) ?? {};
    const names = (Array.isArray(task.states) ? task.states : ["A", "B", "C"]).slice(0, 20);
    const actions = task.actions ?? [
        [0, 1],
        [0, 1],
        [0, 1],
    ];
    const transitions = task.transitions ?? [
        [[1], [0]],
        [[2], [1]],
        [[0], [2]],
    ];
    const reward = task.reward ?? [
        [1, 0],
        [2, 0],
        [1.5, 0],
    ];
    const congestion = task.congestion ?? [1, 0.5, 0.8];
    const gamma = Math.min(0.999, Math.max(0, task.discount ?? 0.9));
    const mu0 = task.initial ?? [1 / 3, 1 / 3, 1 / 3];
    const n = names.length;

    const transitionRow = (s: number, a: number): number[] => {
        const row = new Array<number>(n).fill(0);
        const next = transitions[s]?.[a] ?? [];
        if (next.length === 0) {
            row[s] = 1;
            return row;
        }
        for (const t of next) if (t >= 0 && t < n) row[t] = (row[t] ?? 0) + 1 / next.length;
        return row;
    };

    const expected = (row: number[], v: number[]): number =>
        row.reduce((sum, prob, t) => sum + prob * (v[t] ?? 0), 0);

    const rewardAt = (s: number, a: number, m: number[]): number =>
        (reward[s]?.[a] ?? 0) - (congestion[s] ?? 0) * (m[s] ?? 0);

    const actionValue = (s: number, a: number, m: number[], v: number[]): number =>
        rewardAt(s, a, m) + gamma * expected(transitionRow(s, a), v);

    const solveValue = (m: number[]): { value: number[]; iterations: number } => {
        let v = new Array<number>(n).fill(0);
        let iterations = 0;
        for (; iterations < 500; iterations += 1) {
            const next = names.map((_, s) => {
                const acts = actions[s] ?? [0];
                return Math.max(...acts.map((a) => actionValue(s, a, m, v)));
            });
            const diff = Math.max(...next.map((x, s) => Math.abs(x - (v[s] ?? 0))));
            v = next;
            if (diff < 1e-12) break;
        }
        return { value: v, iterations };
    };

    const greedy = (m: number[], v: number[]): number[] =>
        names.map((_, s) => {
            const acts = actions[s] ?? [0];
            let bestAction = acts[0] ?? 0;
            let bestValue = -Infinity;
            for (const a of acts) {
                const q = actionValue(s, a, m, v);
                if (q > bestValue + 1e-12) {
                    bestValue = q;
                    bestAction = a;
                }
            }
            return bestAction;
        });

    const occupation = (policy: number[]): number[] => {
        let m = [...mu0];
        for (let iter = 0; iter < 5000; iter += 1) {
            const next = names.map((_, s) => {
                let inflow = 0;
                for (let from = 0; from < n; from += 1) {
                    const a = policy[from] ?? 0;
                    inflow += (m[from] ?? 0) * (transitionRow(from, a)[s] ?? 0);
                }
                return (1 - gamma) * (mu0[s] ?? 0) + gamma * inflow;
            });
            const diff = Math.max(...next.map((x, s) => Math.abs(x - (m[s] ?? 0))));
            m = next;
            if (diff < 1e-14) break;
        }
        return m;
    };

    let step = 0;
    const nodes = (
        m: number[],
        v: number[],
        policy: number[],
        active: EntityState,
    ): VisualEntity[] =>
        names.map((name, s) => ({
            id: `state-${s}`,
            type: "node",
            label: `${name} V=${(v[s] ?? 0).toFixed(2)} m=${(m[s] ?? 0).toFixed(2)}`,
            value: name,
            state: policy[s] !== undefined && policy[s]! >= 0 ? active : "unvisited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                index: s,
                action: policy[s] ?? -1,
                value: Number((v[s] ?? 0).toFixed(4)),
                meanField: Number((m[s] ?? 0).toFixed(4)),
            },
        }));

    const edges = (policy: number[]): VisualEdge[] => {
        const out: VisualEdge[] = [];
        for (let s = 0; s < n; s += 1) {
            for (const a of actions[s] ?? [0]) {
                const row = transitionRow(s, a);
                row.forEach((prob, t) => {
                    if (prob <= 0) return;
                    out.push({
                        id: `edge-${s}-${a}-${t}`,
                        sourceId: `state-${s}`,
                        targetId: `state-${t}`,
                        label: `a${a}`,
                        state: policy[s] === a ? "path" : "idle",
                        directed: true,
                    });
                });
            }
        }
        return out;
    };

    const emit = (
        description: string,
        line: number,
        m: number[],
        v: number[],
        policy: number[],
        active: EntityState,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes(m, v, policy, active),
        edges: edges(policy),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            meanField: m.map((x) => Number(x.toFixed(6))),
            value: v.map((x) => Number(x.toFixed(6))),
            policy,
            ...meta,
        },
    });

    const zero = new Array<number>(n).fill(0);
    yield emit(
        `Mean-field game with ${n} states, discount ${gamma.toFixed(3)}, and congestion coefficients [${congestion.join(", ")}].`,
        0,
        mu0,
        zero,
        names.map(() => -1),
        "unvisited",
        { discount: gamma },
    );

    let m = [...mu0];
    yield emit(
        `Initialize the mean field to mu0 = [${m.map((x) => x.toFixed(3)).join(", ")}].`,
        1,
        m,
        zero,
        names.map(() => -1),
        "unvisited",
    );

    let policy: number[] = names.map(() => -1);
    let stable = 0;
    let residual = Infinity;
    let value: number[] = zero;
    let iterations = 0;

    for (let outer = 0; outer < MAX_OUTER; outer += 1) {
        const solved = solveValue(m);
        value = solved.value;
        iterations = solved.iterations;
        yield emit(
            `Outer ${outer}: solve the Bellman equation for V with m fixed (${iterations} value iterations).`,
            2,
            m,
            value,
            policy,
            "comparing",
            { outer, valueIterations: iterations },
        );

        const nextPolicy = greedy(m, value);
        const changed = nextPolicy.some((a, s) => a !== policy[s]);
        policy = nextPolicy;
        yield emit(
            `Greedy policy: [${policy.join(", ")}]${changed ? " (changed)" : " (unchanged)"}.`,
            3,
            m,
            value,
            policy,
            "active",
            { outer, policyChanged: changed },
        );

        const nextM = occupation(policy);
        yield emit(
            `Occupation measure m' = (1 - gamma) mu0 + gamma P_pi^T m' = [${nextM.map((x) => x.toFixed(4)).join(", ")}].`,
            4,
            nextM,
            value,
            policy,
            "visited",
            { outer },
        );

        residual = Math.max(...nextM.map((x, s) => Math.abs(x - (m[s] ?? 0))));
        m = m.map((x, s) => x + 0.5 * ((nextM[s] ?? 0) - x));
        stable = changed || residual > 1e-8 ? 0 : stable + 1;
        yield emit(
            `Damped update m <- m + 0.5 (m' - m), residual ${residual.toExponential(2)}${stable >= 3 ? " (equilibrium reached)" : ""}.`,
            5,
            m,
            value,
            policy,
            stable >= 3 ? "sorted" : "active",
            { outer, residual },
        );

        if (stable >= 3) break;
    }

    yield emit(
        `Answer: equilibrium policy [${policy.join(", ")}] with mean field [${m.map((x) => x.toFixed(4)).join(", ")}], values [${value.map((x) => x.toFixed(4)).join(", ")}], and residual ${residual.toExponential(2)}.`,
        6,
        m,
        value,
        policy,
        "sorted",
        { equilibrium: stable >= 3, residual },
    );
}

const module: AlgorithmModule = {
    id: "mean-field-game-stationary",
    name: "Mean-Field Game (Stationary Equilibrium)",
    category: "dynamic-programming",
    complexity: { time: "O(I (|S|^2 |A| + |S|^3))", space: "O(|S|^2 + |S| |A|)" },
    defaultInput: {
        states: ["A", "B", "C"],
        actions: [
            [0, 1],
            [0, 1],
            [0, 1],
        ],
        transitions: [
            [[1], [0]],
            [[2], [1]],
            [[0], [2]],
        ],
        reward: [
            [1, 0],
            [2, 0],
            [1.5, 0],
        ],
        congestion: [1, 0.5, 0.8],
        discount: 0.9,
        initial: [1 / 3, 1 / 3, 1 / 3],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "read states, actions, transitions, rewards, congestion, discount, and initial distribution",
        "initialize the mean field m <- mu0",
        "given m, solve the Bellman equation for V by value iteration",
        "choose the greedy policy pi(s) = argmax Q(s, a, m)",
        "compute the occupation measure m' = (1 - gamma) mu0 + gamma P_pi^T m'",
        "update m <- m + alpha (m' - m) and measure the residual",
        "repeat until the residual is small; answer: policy, mean field, and value",
    ],
    education: {
        intuition:
            "A mean-field game replaces a huge population of interacting agents by one representative agent plus a distribution. The agent best-responds to the distribution, and the distribution is the long-run flow induced by all agents using the same best response. Equilibrium is the mutual consistency of the value function and the population.",
        invariants: [
            "m stays a probability distribution under the discounted occupation update.",
            "V is the fixed point of the Bellman operator for the current m.",
            "At equilibrium the policy is greedy for V and m is its occupation measure.",
        ],
        correctness:
            "For fixed m, value iteration converges to the unique solution of the discounted Bellman equation because gamma < 1. The occupation operator is also a gamma-contraction, so recomputing m for the greedy policy is well defined. At a fixed point, no agent can improve by changing action while the population stays put, which is exactly a Nash equilibrium of the population game. Damping only affects the path, not the fixed points, so a converged residual certifies consistency.",
        complexityRationale:
            "Each outer iteration solves |S| values with |A| actions and |S| successors, costing O(|S|^2 |A|) per value sweep, and computes an occupation measure with O(|S|^2) work per sweep. The number of iterations I depends on the discount and the damping factor; |S| is the number of states.",
        uses: [
            "Crowd and traffic equilibrium modeling",
            "Game-theoretic reinforcement learning at scale",
            "Economic models of anonymous interacting agents",
        ],
        references: [
            "Lasry and Lions, Mean Field Games, Japanese Journal of Mathematics, 2007",
            "Huang, Caines, and Malhamé, Large-Population Cost-Coupled LQG Problems, IEEE TAC, 2006",
            "Puterman, Markov Decision Processes, Wiley, 1994",
        ],
        workedExample:
            "With three states in a cycle, two actions per state, congestion costs, and discount 0.9, starting from the uniform distribution, the solver alternates a discounted Bellman solve with the occupation update. Within a few damped iterations the policy stops changing and the residual drops below 1e-8, giving a self-consistent policy, value vector, and population distribution.",
    },
};

export default module;
