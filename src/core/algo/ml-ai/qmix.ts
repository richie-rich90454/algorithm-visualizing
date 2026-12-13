/**
 * qmix.ts - QMIX Monotonic Value Factorization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * QMIX learns a joint action-value Q-total for cooperating agents without
 * storing a full joint Q-table. Each agent keeps its own Q-values, and a mixing
 * network combines the chosen values with nonnegative weights produced from
 * the global state. Because every weight is nonnegative, raising one agent's
 * Q-value can never lower Q-total, so a joint greedy action is also greedy for
 * each agent (monotonicity). A state-dependent bias shifts the mixed sum, and a
 * bootstrapped target plus the temporal-difference error complete one update.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(A * S + A * K) for A agents, S state features, K actions
 *   Space: O(A * K + A) for the Q-values, weights, and mixing nodes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Agent nodes reveal their greedy action one at a time.
 *   - A mixing node accumulates the weighted sum, a bias node adds its term,
 *     and an output node shows Q-total.
 *   - A target node exposes the bootstrapped value and the TD error.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface QmixInput {
    agentQ?: number[][];
    state?: number[];
    hyperWeights?: number[][];
    hyperBias?: number[];
    biasWeights?: number[];
    biasBias?: number;
    reward?: number;
    gamma?: number;
    nextAgentQ?: number[][];
}

/** Softplus keeps every mixing weight strictly positive. */
function softplus(x: number): number {
    return x > 30 ? x : Math.log1p(Math.exp(x));
}

function dot(a: number[], b: number[]): number {
    let sum = 0;
    const n = Math.min(a.length, b.length);
    for (let i = 0; i < n; i += 1) sum += (a[i] ?? 0) * (b[i] ?? 0);
    return sum;
}

function argmax(values: number[]): number {
    let best = 0;
    for (let i = 1; i < values.length; i += 1) {
        if ((values[i] ?? 0) > (values[best] ?? 0)) best = i;
    }
    return best;
}

interface Snapshot {
    qValues: number[][];
    actions: number[];
    chosen: number[];
    weights: number[];
    mix: number;
    bias: number;
    qTot: number;
    qTotNext: number;
    target: number;
    tdError: number;
    revealActions: number;
    revealWeights: number;
    revealMix: number;
    showBias: boolean;
    showTarget: boolean;
}

function makeEntities(snapshot: Snapshot): VisualEntity[] {
    const entities: VisualEntity[] = [];
    snapshot.qValues.forEach((q, index) => {
        const revealed = index < snapshot.revealActions;
        const state: EntityState = revealed ? "active" : "idle";
        const action = snapshot.actions[index] ?? 0;
        entities.push({
            id: `agent-${index}`,
            type: "node",
            label: revealed ? `a${index}: Q${action}=${(snapshot.chosen[index] ?? 0).toFixed(2)}` : `a${index}: [${q.map((v) => v.toFixed(1)).join(",")}]`,
            value: revealed ? (snapshot.chosen[index] ?? 0) : q.slice(),
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, action, revealed },
        });
    });
    entities.push({
        id: "mix",
        type: "node",
        label: `sum=${snapshot.mix.toFixed(2)}`,
        value: snapshot.mix,
        state: snapshot.revealMix > 0 ? "comparing" : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { stage: "mixing" },
    });
    entities.push({
        id: "bias",
        type: "node",
        label: `b=${snapshot.bias.toFixed(2)}`,
        value: snapshot.bias,
        state: snapshot.showBias ? "highlight" : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { stage: "bias" },
    });
    entities.push({
        id: "out",
        type: "node",
        label: `Qtot=${snapshot.qTot.toFixed(2)}`,
        value: snapshot.qTot,
        state: snapshot.showTarget ? "sorted" : snapshot.revealMix === snapshot.qValues.length ? "active" : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { stage: "output" },
    });
    entities.push({
        id: "target",
        type: "node",
        label: `y=${snapshot.target.toFixed(2)}`,
        value: snapshot.target,
        state: snapshot.showTarget ? "visited" : "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { stage: "target", tdError: snapshot.tdError },
    });
    return entities;
}

function makeEdges(snapshot: Snapshot): VisualFrame["edges"] {
    const edges: VisualFrame["edges"] = snapshot.qValues.map((_q, index) => ({
        id: `edge-agent-${index}-mix`,
        sourceId: `agent-${index}`,
        targetId: "mix",
        label: index < snapshot.revealWeights ? (snapshot.weights[index] ?? 0).toFixed(2) : "",
        state: index < snapshot.revealWeights ? "active" : "idle",
        directed: true,
    }));
    edges.push({ id: "edge-mix-out", sourceId: "mix", targetId: "out", label: "", state: "active", directed: true });
    edges.push({ id: "edge-bias-out", sourceId: "bias", targetId: "out", label: "", state: snapshot.showBias ? "active" : "idle", directed: true });
    edges.push({ id: "edge-out-target", sourceId: "out", targetId: "target", label: "", state: snapshot.showTarget ? "visited" : "idle", directed: true });
    return edges;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as QmixInput | null) ?? {};
    const agentQ: number[][] = task.agentQ ?? [[1.2, 0.4], [0.3, 1.5], [0.8, 0.6]];
    const state: number[] = task.state ?? [0.5, -0.2];
    const hyperWeights: number[][] = task.hyperWeights ?? [[0.6, -0.4], [-0.3, 0.8], [0.5, 0.5]];
    const hyperBias: number[] = task.hyperBias ?? [0.1, -0.2, 0];
    const biasWeights: number[] = task.biasWeights ?? [0.4, -0.6];
    const biasBias = typeof task.biasBias === "number" ? task.biasBias : 0.2;
    const reward = typeof task.reward === "number" ? task.reward : 1;
    const gamma = typeof task.gamma === "number" ? task.gamma : 0.9;
    const nextAgentQ: number[][] = task.nextAgentQ ?? [[0.9, 0.2], [0.1, 1.1], [0.7, 0.5]];

    const n = agentQ.length;
    const actions = agentQ.map((q) => argmax(q));
    const chosen = agentQ.map((q, index) => q[actions[index] ?? 0] ?? 0);
    const weights = agentQ.map((_q, index) => softplus(dot(hyperWeights[index] ?? [], state) + (hyperBias[index] ?? 0)));
    const bias = Math.tanh(dot(biasWeights, state) + biasBias);
    const mix = chosen.reduce((sum, value, index) => sum + value * (weights[index] ?? 0), 0);
    const qTot = mix + bias;
    const nextChosen = nextAgentQ.map((q) => q[argmax(q)] ?? 0);
    const qTotNext = nextChosen.reduce((sum, value, index) => sum + value * (weights[index] ?? 0), 0) + bias;
    const target = reward + gamma * qTotNext;
    const tdError = target - qTot;

    let step = 0;
    let revealActions = 0;
    let revealWeights = 0;
    let revealMix = 0;
    let runningMix = 0;
    let showBias = false;
    let showTarget = false;

    const meta = (extra: Record<string, MetaValue> = {}): Record<string, MetaValue> => ({
        actions: [...actions],
        chosen: [...chosen],
        weights: [...weights],
        mix: runningMix,
        bias,
        qTot,
        qTotNext,
        target,
        tdError,
        reward,
        gamma,
        qValues: agentQ,
        ...extra,
    });

    const frame = (description: string, codeLineNumber: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const snapshot: Snapshot = {
            qValues: agentQ,
            actions,
            chosen,
            weights,
            mix: runningMix,
            bias: showBias ? bias : 0,
            qTot: showBias ? qTot : 0,
            qTotNext,
            target,
            tdError,
            revealActions,
            revealWeights,
            revealMix,
            showBias,
            showTarget,
        };
        return {
            stepNumber: step,
            entities: makeEntities(snapshot),
            edges: makeEdges(snapshot),
            description,
            codeLineNumber,
            layout: "graph",
            meta: meta(extra),
        };
    };

    yield frame(`Initialize Q-values for ${n} agents and prepare the mixing network.`, 0);
    step += 1;

    for (let index = 0; index < n; index += 1) {
        revealActions = index + 1;
        yield frame(`Agent ${index} picks action ${actions[index] ?? 0} with Q = ${(chosen[index] ?? 0).toFixed(3)}.`, 1);
        step += 1;
    }

    for (let index = 0; index < n; index += 1) {
        revealWeights = index + 1;
        yield frame(`Hypernetwork turns the state into mixing weight ${(weights[index] ?? 0).toFixed(3)} for agent ${index}.`, 2);
        step += 1;
    }

    for (let index = 0; index < n; index += 1) {
        revealMix = index + 1;
        runningMix += (chosen[index] ?? 0) * (weights[index] ?? 0);
        yield frame(`Add weight times value for agent ${index}; partial sum is ${runningMix.toFixed(3)}.`, 3);
        step += 1;
    }

    showBias = true;
    yield frame(`Add the state bias ${bias.toFixed(3)} to obtain Q-total ${qTot.toFixed(3)}.`, 4);
    step += 1;

    showTarget = true;
    yield frame(`Bootstrap the next state for Q-total ${qTotNext.toFixed(3)} and target ${target.toFixed(3)}.`, 5);
    step += 1;

    yield frame(`Temporal-difference error is target minus Q-total = ${tdError.toFixed(3)}.`, 6);
    step += 1;

    yield frame(`Done: monotone mixing keeps every weight positive, so joint greedy equals per-agent greedy.`, 7);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Cooperative agents each score their own actions, but the team needs one value for the joint action. QMIX mixes the individual values with weights that depend on the global state and are always positive. Positive weights mean the team value rises whenever any agent's value rises, so the team's best joint action can be assembled from each agent's best action.",
        invariants: [
            "Every mixing weight is the softplus of a hypernetwork output, so it is strictly positive.",
            "Q-total is the weighted sum of chosen agent values plus a state-dependent bias.",
            "Increasing one agent's chosen value cannot decrease Q-total.",
        ],
        correctness:
            "Because each weight is nonnegative, the partial derivative of Q-total with respect to any agent value is nonnegative. Therefore an argmax over the joint action can be found by maximizing each agent independently, which is the monotonicity property QMIX is designed to guarantee. The target is the usual one-step bootstrapped return, and the TD error is its difference from Q-total.",
        complexityRationale:
            "Choosing actions scans K values for each of A agents, the hypernetwork evaluates A weights from S state features, and the mixing sum touches A terms, for O(A S + A K) time. Storing the Q-values, weights, and graph nodes takes O(A K + A) space.",
        uses: [
            "Cooperative multi-agent reinforcement learning",
            "StarCraft unit micromanagement benchmarks",
            "Any team control problem with decentralized execution",
        ],
        references: [
            "Rashid et al., QMIX: Monotonic Value Function Factorisation, ICML 2018",
            "Watkins and Dayan, Q-learning, Machine Learning 1992",
        ],
        workedExample:
            "With three agents whose greedy values are 1.2, 1.5, and 0.8 and positive weights 0.55, 0.42, and 0.60, the mixed sum is about 1.72. The state bias 0.18 raises Q-total to about 1.90. Raising the middle agent's value to 2.0 adds 0.42 times 0.5 to Q-total, so it cannot fall.",
    },
    id: "qmix",
    name: "QMIX Value Factorization",
    category: "ml-ai",
    complexity: { time: "O(A * S + A * K)", space: "O(A * K + A)" },
    defaultInput: {
        agentQ: [
            [1.2, 0.4],
            [0.3, 1.5],
            [0.8, 0.6],
        ],
        state: [0.5, -0.2],
        hyperWeights: [
            [0.6, -0.4],
            [-0.3, 0.8],
            [0.5, 0.5],
        ],
        hyperBias: [0.1, -0.2, 0],
        biasWeights: [0.4, -0.6],
        biasBias: 0.2,
        reward: 1,
        gamma: 0.9,
        nextAgentQ: [
            [0.9, 0.2],
            [0.1, 1.1],
            [0.7, 0.5],
        ],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize per-agent Q-values for the current state",
        "choose each agent's action with the largest Q-value",
        "compute nonnegative mixing weights from the global state",
        "combine the chosen values into the mixed sum",
        "add the state-dependent bias to obtain Q-total",
        "evaluate the next state to form the bootstrapped target",
        "compute the temporal-difference error",
        "done: report Q-total, the target, and the TD error",
    ],
};

export default module;
