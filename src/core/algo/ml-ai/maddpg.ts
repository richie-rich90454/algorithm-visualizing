/**
 * maddpg.ts - Multi-Agent Deep Deterministic Policy Gradient
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * MADDPG trains one deterministic actor per agent while a centralized critic
 * scores the joint action. Each actor updates its own weights using the
 * gradient of the shared critic, so it accounts for the other agents' choices.
 * Here the actors are one-dimensional tanh policies and the critic is a
 * quadratic cooperative score, which keeps every gradient exact.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(episodes * agents * features)
 *   Space: O(1) for the actor parameters
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each agent is a node at (state, action) and the target sits at the origin.
 *   - The edge between agents carries the joint critic value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Deterministic mulberry32 pseudo-random generator. */
function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

interface Snapshot {
    episode: number;
    s1: number;
    s2: number;
    a1: number;
    a2: number;
    q: number;
    dq1: number;
    dq2: number;
    g1: number;
    g2: number;
    w1: number;
    b1: number;
    w2: number;
    b2: number;
}

/** Build the two agent nodes and the target node. */
function makeEntities(snap: Snapshot, active: number): VisualEntity[] {
    const state = (index: number): EntityState =>
        active < 0 ? "visited" : index === active ? "active" : "visited";
    return [
        {
            id: "agent-0",
            type: "node",
            label: `a1=${snap.a1.toFixed(3)}`,
            value: snap.a1,
            state: state(0),
            x: snap.s1,
            y: snap.a1,
            width: 0,
            height: 0,
            metadata: {
                episode: snap.episode,
                state: snap.s1,
                action: snap.a1,
                w: snap.w1,
                b: snap.b1,
            },
        },
        {
            id: "agent-1",
            type: "node",
            label: `a2=${snap.a2.toFixed(3)}`,
            value: snap.a2,
            state: state(1),
            x: snap.s2,
            y: snap.a2,
            width: 0,
            height: 0,
            metadata: {
                episode: snap.episode,
                state: snap.s2,
                action: snap.a2,
                w: snap.w2,
                b: snap.b2,
            },
        },
        {
            id: "target",
            type: "node",
            label: "target",
            value: 0,
            state: "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { episode: snap.episode },
        },
    ];
}

/** One frame of the joint training snapshot. */
function makeFrame(
    step: number,
    snap: Snapshot,
    description: string,
    codeLineNumber: number,
    active: number,
): VisualFrame {
    return {
        stepNumber: step,
        entities: makeEntities(snap, active),
        edges: [
            {
                id: "edge-agents",
                sourceId: "agent-0",
                targetId: "agent-1",
                label: `Q=${snap.q.toFixed(3)}`,
                state: "active",
                directed: false,
            },
        ],
        description,
        codeLineNumber,
        layout: "point",
        meta: {
            episode: snap.episode,
            s1: snap.s1,
            s2: snap.s2,
            a1: snap.a1,
            a2: snap.a2,
            q: snap.q,
            dq1: snap.dq1,
            dq2: snap.dq2,
            g1: snap.g1,
            g2: snap.g2,
            w1: snap.w1,
            b1: snap.b1,
            w2: snap.w2,
            b2: snap.b2,
        },
    };
}

/** The MADDPG generator over a cooperative two-agent task. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            episodes?: number;
            learningRate?: number;
            seed?: number;
            coupling?: number;
        } | null) ?? {};
    const episodes =
        typeof task.episodes === "number"
            ? Math.max(1, Math.min(100, Math.floor(task.episodes)))
            : 8;
    const learningRate = typeof task.learningRate === "number" ? task.learningRate : 0.05;
    const seed = typeof task.seed === "number" ? task.seed : 7;
    const coupling = typeof task.coupling === "number" ? task.coupling : 0.5;
    const rng = makeRng(seed);

    let w1 = 0.2;
    let b1 = 0;
    let w2 = 0.2;
    let b2 = 0;
    let step = 0;
    let snap: Snapshot = {
        episode: 0,
        s1: 0,
        s2: 0,
        a1: 0,
        a2: 0,
        q: 0,
        dq1: 0,
        dq2: 0,
        g1: 0,
        g2: 0,
        w1,
        b1,
        w2,
        b2,
    };

    yield makeFrame(
        step,
        snap,
        `Initialize both actors with weights ${w1.toFixed(2)} and zero bias; coupling ${coupling}.`,
        0,
        -1,
    );
    step += 1;

    for (let episode = 1; episode <= episodes; episode += 1) {
        const s1 = 2 * rng() - 1;
        const s2 = 2 * rng() - 1;
        snap = { ...snap, episode, s1, s2 };
        yield makeFrame(
            step,
            snap,
            `Episode ${episode}: sampled states (${s1.toFixed(3)}, ${s2.toFixed(3)}).`,
            1,
            -1,
        );
        step += 1;

        const a1 = Math.tanh(w1 * s1 + b1);
        const a2 = Math.tanh(w2 * s2 + b2);
        snap = { ...snap, a1, a2 };
        yield makeFrame(
            step,
            snap,
            `Actors chose actions (${a1.toFixed(3)}, ${a2.toFixed(3)}).`,
            2,
            -1,
        );
        step += 1;

        const q = -((s1 + a1) ** 2 + (s2 + a2) ** 2 + coupling * (a1 - a2) ** 2);
        snap = { ...snap, q };
        yield makeFrame(
            step,
            snap,
            `Centralized critic scores the joint action: Q = ${q.toFixed(4)}.`,
            3,
            -1,
        );
        step += 1;

        const dq1 = -2 * (s1 + a1) - 2 * coupling * (a1 - a2);
        const dq2 = -2 * (s2 + a2) + 2 * coupling * (a1 - a2);
        snap = { ...snap, dq1, dq2 };
        yield makeFrame(
            step,
            snap,
            `Critic gradients: dQ/da1 = ${dq1.toFixed(4)}, dQ/da2 = ${dq2.toFixed(4)}.`,
            3,
            -1,
        );
        step += 1;

        const g1 = dq1 * (1 - a1 * a1);
        const g2 = dq2 * (1 - a2 * a2);
        snap = { ...snap, g1, g2 };
        yield makeFrame(
            step,
            snap,
            `Chain rule through tanh: actor gradients (${g1.toFixed(4)}, ${g2.toFixed(4)}).`,
            4,
            -1,
        );
        step += 1;

        w1 += learningRate * g1 * s1;
        b1 += learningRate * g1;
        w2 += learningRate * g2 * s2;
        b2 += learningRate * g2;
        snap = { ...snap, w1, b1, w2, b2 };
        yield makeFrame(
            step,
            snap,
            `Ascended the actors: w1=${w1.toFixed(4)}, w2=${w2.toFixed(4)}.`,
            4,
            -1,
        );
        step += 1;
    }

    yield makeFrame(
        step,
        snap,
        `Done: final joint value ${snap.q.toFixed(4)} with weights (${w1.toFixed(4)}, ${w2.toFixed(4)}).`,
        5,
        -1,
    );
}

/** The MADDPG module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "In multi-agent learning each actor only sees its own observation, but the value of its action depends on what the others do. MADDPG keeps the actors decentralized and gives each one a critic that sees the whole joint state and action. The actor then follows the gradient of that shared critic, which credits it for the effect of its action on the team.",
        invariants: [
            "Every actor remains a function of its own observation only.",
            "The critic is centralized: it scores the joint action of all agents.",
            "Each actor update is an ascent step on the same joint critic value.",
        ],
        correctness:
            "For a differentiable joint critic Q(s, a1, a2) and deterministic actors a_i = mu_i(s_i), the chain rule gives the policy gradient of agent i as the critic gradient with respect to a_i times the actor Jacobian. Ascending that expression improves Q to first order, and the multi-agent actor-critic theorem guarantees convergence to a local optimum under decaying step sizes and bounded gradients.",
        complexityRationale:
            "Each episode evaluates two linear actors and one quadratic critic, a constant number of operations per agent, so time grows with the episode count and the number of agents. Only the actor parameters and the current snapshot are stored, so space is constant.",
        uses: [
            "Cooperative robot teams with continuous controls",
            "Multi-agent games with mixed incentives",
            "Traffic signal control where local policies share a global reward",
        ],
        references: [
            "Lowe et al., Multi-Agent Actor-Critic for Mixed Cooperative-Competitive Environments, NeurIPS 2017",
            "Konda and Tsitsiklis, Actor-Critic Algorithms, SIAM Journal on Control and Optimization, 2003",
        ],
        workedExample:
            "With both states at 1 and actions near 0, the critic is -(1)^2 - (1)^2 = -2. The gradient with respect to each action is -2, so each actor moves its action negative, reducing the distance to the target. The coupling term shrinks once the two actions agree.",
    },
    id: "maddpg",
    name: "Multi-Agent DDPG",
    category: "ml-ai",
    complexity: { time: "O(episodes * agents * features)", space: "O(1)" },
    defaultInput: { episodes: 8, learningRate: 0.05, seed: 7, coupling: 0.5 },
    visualType: "point",
    run,
    pseudocode: [
        "initialize actor weights w1, b1, w2, b2 and the target",
        "for each episode sample both agent states s1, s2",
        "each actor picks action a_i = tanh(w_i s_i + b_i) and the centralized critic scores the joint action",
        "for each agent compute dQ/da_i from the joint score",
        "multiply by the actor derivative (1 - a_i^2) and ascend w_i and b_i by the learning rate times that gradient",
        "done: report final actor weights and joint critic value",
    ],
};

export default module;
