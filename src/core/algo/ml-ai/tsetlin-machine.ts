/**
 * tsetlin-machine.ts - Tsetlin Machine for Binary Classification
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Tsetlin machine learns a set of conjunctive clauses over binary features.
 * Every literal of every clause is controlled by a Tsetlin automaton whose
 * state decides whether the literal is included in the clause. Positive
 * clauses vote for class one and negative clauses vote for class zero. After
 * each example the automata of the firing clauses are rewarded or penalized,
 * which pushes useful literals into their clauses and useless ones out.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(examples * epochs * clauses * literals)
 *   Space: O(clauses * literals) for the automaton states
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per literal per clause shows the automaton state.
 *   - Cells above the inclusion threshold are drawn as included literals.
 *   - meta carries the clause states, firing pattern, and vote per frame.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface TsetlinExample {
    x: number[];
    y: number;
}

interface TsetlinInput {
    examples?: TsetlinExample[];
    positiveClauses?: number;
    negativeClauses?: number;
    threshold?: number;
    epochs?: number;
    seed?: number;
}

interface Clause {
    /** 1 for a clause that votes for class one, 0 for class zero. */
    polarity: number;
    /** One automaton state per literal, kept in [1, 2 * threshold]. */
    states: number[];
}

function makeRng(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (Math.imul(1664525, s) + 1013904223) >>> 0;
        return (s + 0.5) / 4294967296;
    };
}

function shuffle<T>(items: T[], rng: () => number): T[] {
    const out = items.slice();
    for (let i = out.length - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = out[i]!;
        out[i] = out[j]!;
        out[j] = tmp;
    }
    return out;
}

/** A clause fires when every included literal is true in the example. */
function fires(clause: Clause, x: number[], threshold: number): boolean {
    return clause.states.every((state, i) => state <= threshold || (x[i] ?? 0) === 1);
}

function votes(clauses: Clause[], x: number[], threshold: number): { pos: number; neg: number; vote: number; fired: boolean[] } {
    let pos = 0;
    let neg = 0;
    const fired = clauses.map((clause) => {
        const hit = fires(clause, x, threshold);
        if (hit) {
            if (clause.polarity === 1) pos += 1;
            else neg += 1;
        }
        return hit;
    });
    return { pos, neg, vote: pos - neg, fired };
}

/** Type I (reward) or Type II (penalty) feedback on one clause. */
function reinforce(clause: Clause, x: number[], threshold: number, reward: boolean): void {
    const limit = 2 * threshold;
    clause.states = clause.states.map((state, i) => {
        const included = state > threshold;
        const agrees = (x[i] ?? 0) === 1;
        let delta: number;
        if (reward) {
            delta = included === agrees ? 1 : -1;
        } else {
            delta = included === agrees ? -1 : 1;
        }
        return Math.max(1, Math.min(limit, state + delta));
    });
}

function cells(clauses: Clause[], threshold: number, changed: Set<string>): VisualEntity[] {
    const entities: VisualEntity[] = [];
    clauses.forEach((clause, row) => {
        clause.states.forEach((state, col) => {
            const included = state > threshold;
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: `${state}${included ? "+" : "-"}`,
                value: state,
                state: changed.has(`${row}-${col}`) ? "highlight" : included ? "active" : "idle",
                x: col,
                y: row,
                width: 0,
                height: 0,
                metadata: { row, col, state, included, polarity: clause.polarity },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TsetlinInput | null) ?? {};
    const examples: TsetlinExample[] = Array.isArray(task.examples) && task.examples.length > 0
        ? task.examples.map((example) => ({ x: example.x.map((v) => (v ? 1 : 0)), y: example.y ? 1 : 0 }))
        : [
              { x: [0, 0], y: 0 },
              { x: [0, 1], y: 1 },
              { x: [1, 0], y: 1 },
              { x: [1, 1], y: 0 },
          ];
    const features = Math.max(1, examples[0]?.x.length ?? 1);
    const positive = Math.max(1, Math.min(8, Math.floor(Number(task.positiveClauses ?? 2)) || 2));
    const negative = Math.max(1, Math.min(8, Math.floor(Number(task.negativeClauses ?? 2)) || 2));
    const threshold = Math.max(1, Math.min(12, Math.floor(Number(task.threshold ?? 3)) || 3));
    const epochs = Math.max(1, Math.min(20, Math.floor(Number(task.epochs ?? 6)) || 6));
    const seed = Math.max(1, Math.floor(Number(task.seed ?? 11)) || 11);
    const rng = makeRng(seed);

    const clauses: Clause[] = [
        ...Array.from({ length: positive }, () => ({ polarity: 1, states: new Array<number>(features).fill(threshold) })),
        ...Array.from({ length: negative }, () => ({ polarity: 0, states: new Array<number>(features).fill(threshold) })),
    ];

    let step = 0;
    let processed = 0;
    let correct = 0;

    yield {
        stepNumber: step,
        entities: cells(clauses, threshold, new Set()),
        edges: [],
        description: `Initialized ${clauses.length} clauses over ${features} literals; every automaton starts at the exclusion threshold ${threshold}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: clauses.length, cols: features, threshold, clauseStates: clauses.map((c) => c.states.slice()), processed, correct },
    };
    step += 1;

    for (let epoch = 0; epoch < epochs; epoch += 1) {
        for (const example of shuffle(examples, rng)) {
            const x = example.x;
            const y = example.y;
            const before = votes(clauses, x, threshold);

            yield {
                stepNumber: step,
                entities: cells(clauses, threshold, new Set()),
                edges: [],
                description: `Example (${x.join(", ")}) labeled ${y}: clause outputs ${before.fired.map((f) => (f ? 1 : 0)).join(" ")}.`,
                codeLineNumber: 1,
                layout: "grid",
                meta: {
                    rows: clauses.length,
                    cols: features,
                    threshold,
                    x,
                    y,
                    clauseStates: clauses.map((c) => c.states.slice()),
                    fired: before.fired,
                },
            };
            step += 1;

            yield {
                stepNumber: step,
                entities: [
                    { id: "vote-pos", type: "cell" as const, label: `positive votes ${before.pos}`, value: before.pos, state: "active" as const, x: 0, y: 0, width: 0, height: 0, metadata: { row: 0, col: 0, role: "positive" } },
                    { id: "vote-neg", type: "cell" as const, label: `negative votes ${before.neg}`, value: before.neg, state: "active" as const, x: 1, y: 0, width: 0, height: 0, metadata: { row: 0, col: 1, role: "negative" } },
                    { id: "vote-total", type: "cell" as const, label: `vote ${before.vote}`, value: before.vote, state: "highlight" as const, x: 2, y: 0, width: 0, height: 0, metadata: { row: 0, col: 2, role: "vote" } },
                ],
                edges: [],
                description: `Positive clauses cast ${before.pos} votes and negative clauses cast ${before.neg}, for a total vote of ${before.vote}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { threshold, x, y, pos: before.pos, neg: before.neg, vote: before.vote, fired: before.fired, clauseStates: clauses.map((c) => c.states.slice()) },
            };
            step += 1;

            const prediction = before.vote > 0 ? 1 : 0;
            const agreed = prediction === y;
            const toReward: number[] = [];
            const toPenalize: number[] = [];
            clauses.forEach((clause, index) => {
                if (!before.fired[index]) return;
                const votesForLabel = (clause.polarity === 1 && y === 1) || (clause.polarity === 0 && y === 0);
                if (votesForLabel) toReward.push(index);
                else toPenalize.push(index);
            });

            yield {
                stepNumber: step,
                entities: cells(clauses, threshold, new Set([...toReward, ...toPenalize].map((row) => `${row}-0`))),
                edges: [],
                description: agreed
                    ? `Prediction ${prediction} matches the label: reward clauses ${toReward.join(", ") || "none"} and penalize ${toPenalize.join(", ") || "none"}.`
                    : `Prediction ${prediction} misses the label ${y}: penalize clauses ${toPenalize.join(", ") || "none"} and reward ${toReward.join(", ") || "none"}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: {
                    rows: clauses.length,
                    cols: features,
                    threshold,
                    x,
                    y,
                    vote: before.vote,
                    prediction,
                    agreed,
                    reward: toReward,
                    penalize: toPenalize,
                    clauseStates: clauses.map((c) => c.states.slice()),
                },
            };
            step += 1;

            const changed = new Set<string>();
            for (const row of toReward) {
                const clause = clauses[row];
                if (!clause) continue;
                reinforce(clause, x, threshold, true);
                clause.states.forEach((_value, col) => changed.add(`${row}-${col}`));
            }
            for (const row of toPenalize) {
                const clause = clauses[row];
                if (!clause) continue;
                reinforce(clause, x, threshold, false);
                clause.states.forEach((_value, col) => changed.add(`${row}-${col}`));
            }

            yield {
                stepNumber: step,
                entities: cells(clauses, threshold, changed),
                edges: [],
                description: `Moved ${changed.size} automata toward inclusion or exclusion according to the feedback.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { rows: clauses.length, cols: features, threshold, x, y, clauseStates: clauses.map((c) => c.states.slice()) },
            };
            step += 1;

            processed += 1;
            if (agreed) correct += 1;
            yield {
                stepNumber: step,
                entities: cells(clauses, threshold, new Set()),
                edges: [],
                description: `Recorded the example: running accuracy ${((correct / processed) * 100).toFixed(1)}% over ${processed} examples.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: {
                    rows: clauses.length,
                    cols: features,
                    threshold,
                    x,
                    y,
                    prediction,
                    agreed,
                    processed,
                    correct,
                    runningAccuracy: processed > 0 ? correct / processed : 0,
                    clauseStates: clauses.map((c) => c.states.slice()),
                },
            };
            step += 1;
        }
    }

    let correctFinal = 0;
    for (const example of examples) {
        const result = votes(clauses, example.x, threshold);
        if ((result.vote > 0 ? 1 : 0) === example.y) correctFinal += 1;
    }
    const accuracy = examples.length > 0 ? correctFinal / examples.length : 0;

    yield {
        stepNumber: step,
        entities: cells(clauses, threshold, new Set()),
        edges: [],
        description: `Done after ${epochs} epochs: training accuracy ${(accuracy * 100).toFixed(1)}% with ${clauses.filter((c) => c.states.some((s) => s > threshold)).length} clauses that include at least one literal.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            rows: clauses.length,
            cols: features,
            threshold,
            epochs,
            accuracy,
            processed,
            correct,
            runningAccuracy: processed > 0 ? correct / processed : 0,
            clauseStates: clauses.map((c) => c.states.slice()),
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Each clause is a conjunction such as x1 AND NOT x2, and every literal in it can be switched on or off. A bank of Tsetlin automata makes those switches: a state above the threshold includes the literal, a state below leaves it out. Clauses that fire vote for their class, and after each example the automata in firing clauses are nudged so that correct clauses grow stronger and wrong clauses lose their literals.",
        invariants: [
            "Every automaton state stays between one and twice the threshold.",
            "A clause fires exactly when each of its included literals is true in the example.",
            "The vote is the number of firing positive clauses minus the number of firing negative clauses.",
        ],
        correctness:
            "Reward feedback moves automata toward the configuration that agrees with the example, while penalty feedback moves them away, so over repeated examples the expected state drift favors literals that co-occur with the label. The machine is a stochastic learner rather than an exact optimizer; the final frame reports the measured training accuracy, and the test recomputes that accuracy directly from the learned literal masks instead of trusting the module.",
        complexityRationale:
            "Each example evaluates every clause over every literal once, and the feedback touches only firing clauses, so one pass costs O(clauses * literals). Over E examples and P epochs the total is O(E * P * clauses * literals), and only the automaton states are stored.",
        uses: [
            "Interpretable binary classification with conjunctive rules",
            "Embedded and edge learning where only bitwise operations are affordable",
            "Pattern recognition tasks such as digit and sensor-signal classification",
        ],
        references: [
            "Tsetlin, On Behaviour of Finite Automata in Random Medium, 1961",
            "Granmo, The Tsetlin Machine: A Game Theoretic Bandit Driven Approach to Optimal Pattern Recognition, 2018",
        ],
        workedExample:
            "For exclusive-or the only useful clauses are x1 AND NOT x2 and NOT x1 AND x2. Starting from all literals excluded, every clause fires on every example and the vote is always zero. Reward feedback on the correct class slowly includes the literals that match, while penalty feedback on the wrong class excludes the ones that do not, until the two positive clauses separate the classes.",
    },
    id: "tsetlin-machine",
    name: "Tsetlin Machine",
    category: "ml-ai",
    complexity: { time: "O(examples * epochs * clauses * literals)", space: "O(clauses * literals)" },
    defaultInput: {
        examples: [
            { x: [0, 0], y: 0 },
            { x: [0, 1], y: 1 },
            { x: [1, 0], y: 1 },
            { x: [1, 1], y: 0 },
        ],
        positiveClauses: 2,
        negativeClauses: 2,
        threshold: 3,
        epochs: 6,
        seed: 11,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize every automaton to the exclusion threshold and mark all literals as excluded",
        "for each training example, evaluate every clause against its included literals",
        "sum the firing positive clauses and subtract the firing negative clauses to get the vote",
        "reward the firing clauses that agree with the label and penalize the ones that disagree",
        "move each automaton toward inclusion when its literal is rewarded and toward exclusion when it is penalized",
        "record the clause outputs, the vote, and the automaton states",
        "done: report the learned clauses and the training accuracy",
    ],
};

export default module;
