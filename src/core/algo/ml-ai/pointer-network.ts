/**
 * pointer-network.ts - Pointer Network Attention
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A pointer network reads a variable-length sequence into encoder states and
 * then uses a decoder query to produce a probability distribution over the
 * *input positions* rather than over a fixed vocabulary. Each position is
 * scored by a small tanh attention, the scores are normalized with a softmax,
 * and the position with the largest weight is selected. This is how models
 * learn to copy, sort, or select elements of their own input.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n input positions
 *   Space: O(n) for the scores and weights
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per input position shows the encoder value, the score, or the
 *     attention weight depending on the phase.
 *   - The selected position is highlighted once the pointer is chosen.
 *   - meta carries the hidden states, scores, weights, and pointer index.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    sequence?: number[];
    query?: number;
    scorer?: number[];
}

/** Build one bar per position with the given values and labels. */
function makeBars(values: number[], labels: string[], states: EntityState[]): VisualEntity[] {
    return values.map((value, index) => ({
        id: `pos-${index}`,
        type: "bar" as const,
        label: labels[index] ?? String(index),
        value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** Numerically stable softmax. */
function softmax(scores: number[]): number[] {
    const peak = Math.max(...scores);
    const exps = scores.map((score) => Math.exp(score - peak));
    const total = exps.reduce((acc, value) => acc + value, 0) || 1;
    return exps.map((value) => value / total);
}

/** The pointer-network attention pass. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const sequence = Array.isArray(task.sequence)
        ? task.sequence.filter((v): v is number => typeof v === "number" && Number.isFinite(v))
        : [0.5, 2, -1, 3];
    const query = typeof task.query === "number" ? task.query : 1.5;
    const scorer = task.scorer ?? [1, -0.5];

    const hidden: number[][] = [];
    const scores: number[] = [];
    let weights: number[] = [];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(
            sequence,
            sequence.map((value, index) => `x${index + 1}=${value}`),
            sequence.map(() => "idle" as EntityState),
        ),
        edges: [],
        description: `Initialize ${sequence.length} encoder states for the input sequence.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { length: sequence.length, query },
    };
    step += 1;

    for (let i = 0; i < sequence.length; i += 1) {
        const x = sequence[i] ?? 0;
        hidden[i] = [Math.tanh(x), Math.tanh(0.5 * x)];
        const states = sequence.map((_, index): EntityState => (index === i ? "active" : "idle"));
        yield {
            stepNumber: step,
            entities: makeBars(
                hidden.map((h) => h[0] ?? 0),
                hidden.map((h, index) => `h${index + 1}=${(h[0] ?? 0).toFixed(2)}`),
                states,
            ),
            edges: [],
            description: `Encode x${i + 1} = ${x} into h${i + 1} = (${(hidden[i]?.[0] ?? 0).toFixed(3)}, ${(hidden[i]?.[1] ?? 0).toFixed(3)}).`,
            codeLineNumber: 1,
            layout: "array",
            meta: { index: i, hidden0: hidden[i]?.[0] ?? 0, hidden1: hidden[i]?.[1] ?? 0 },
        };
        step += 1;
    }

    const queryVector = [query, 0.5 * query];
    yield {
        stepNumber: step,
        entities: makeBars(
            hidden.map((h) => h[0] ?? 0),
            hidden.map((h, index) => `h${index + 1}`),
            hidden.map(() => "visited" as EntityState),
        ),
        edges: [],
        description: `Form the decoder query q = (${queryVector[0]}, ${queryVector[1]}).`,
        codeLineNumber: 2,
        layout: "array",
        meta: { query0: queryVector[0], query1: queryVector[1] },
    };
    step += 1;

    for (let i = 0; i < hidden.length; i += 1) {
        const h = hidden[i] ?? [0, 0];
        const pre = [
            Math.tanh((h[0] ?? 0) + (queryVector[0] ?? 0)),
            Math.tanh((h[1] ?? 0) + (queryVector[1] ?? 0)),
        ];
        scores[i] = (scorer[0] ?? 0) * (pre[0] ?? 0) + (scorer[1] ?? 0) * (pre[1] ?? 0);
    }
    yield {
        stepNumber: step,
        entities: makeBars(
            scores,
            scores.map((score, index) => `u${index + 1}=${score.toFixed(3)}`),
            scores.map(() => "comparing" as EntityState),
        ),
        edges: [],
        description: `Score every position with u_i = v^T tanh(W h_i + q): (${scores.map((s) => s.toFixed(3)).join(", ")}).`,
        codeLineNumber: 3,
        layout: "array",
        meta: { scores: [...scores] },
    };
    step += 1;

    weights = softmax(scores);
    yield {
        stepNumber: step,
        entities: makeBars(
            weights,
            weights.map((weight, index) => `p${index + 1}=${weight.toFixed(3)}`),
            weights.map(() => "highlight" as EntityState),
        ),
        edges: [],
        description: `Normalize the scores into a pointer distribution: (${weights.map((w) => w.toFixed(3)).join(", ")}).`,
        codeLineNumber: 4,
        layout: "array",
        meta: { weights: [...weights] },
    };
    step += 1;

    let pointer = 0;
    for (let i = 1; i < weights.length; i += 1) {
        if ((weights[i] ?? 0) > (weights[pointer] ?? 0)) pointer = i;
    }
    yield {
        stepNumber: step,
        entities: makeBars(
            weights,
            weights.map((weight, index) => `p${index + 1}=${weight.toFixed(3)}`),
            weights.map((_, index): EntityState => (index === pointer ? "sorted" : "idle")),
        ),
        edges: [],
        description: `Select position ${pointer + 1} because it carries the largest weight ${(weights[pointer] ?? 0).toFixed(3)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { pointer, maxWeight: weights[pointer] ?? 0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(
            weights,
            weights.map((weight, index) => `p${index + 1}=${weight.toFixed(3)}`),
            weights.map((_, index): EntityState => (index === pointer ? "sorted" : "idle")),
        ),
        edges: [],
        description: `Done: the network points at input index ${pointer}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { pointer, weights: [...weights] },
    };
}

/** The pointer-network module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A pointer network replaces the usual fixed output vocabulary with the input sequence itself. Each input element becomes a key, a decoder query is compared against every key, and the resulting softmax is a distribution over positions. The model can therefore output an index into an input whose length changes from example to example, which a fixed-size classifier cannot do.",
        invariants: [
            "One score and one weight exist for every input position, never for a position that is not in the input.",
            "The weights are nonnegative and sum to one after the softmax.",
            "The chosen pointer is the index of the largest weight.",
        ],
        correctness:
            "The attention scores are finite because tanh is bounded and the scorer has finite weights, so the softmax is well defined and sums to one. Taking the argmax of the normalized weights returns the most probable input position. Because every term depends on position i only through its own hidden state, the distribution is equivariant to reordering the input together with the positions it indexes.",
        complexityRationale:
            "Encoding each of the n positions costs a constant amount of work, and scoring and normalizing them costs another constant amount per position, so both phases are linear. Only the n scores and weights must be retained, giving linear space.",
        uses: [
            "Learning to sort, copy, and select from variable-length inputs",
            "Extractive question answering and summarization spans",
            "Combinatorial optimization heuristics such as learned traveling-salesman constructors",
        ],
        references: [
            "Vinyals, Fortunato, and Jaitly, Pointer Networks, Advances in Neural Information Processing Systems, 2015",
            "Bahdanau, Cho, and Bengio, Neural Machine Translation by Jointly Learning to Align and Translate, ICLR, 2015",
        ],
        workedExample:
            "For the sequence (0.5, 2, -1, 3) and query 1.5, the encoder states are tanh of each value and half of it. The query adds (1.5, 0.75) before the tanh, and the scorer (1, -0.5) turns each into a single number. The largest score belongs to the element closest to the query, which receives the largest weight and becomes the pointer.",
    },
    id: "pointer-network",
    name: "Pointer Network",
    category: "ml-ai",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { sequence: [0.5, 2, -1, 3], query: 1.5, scorer: [1, -0.5] },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the encoder hidden states",
        "for each element: encode x_i into h_i",
        "form the decoder query q",
        "score each position: u_i = v^T tanh(W h_i + q)",
        "convert the scores to a distribution with softmax",
        "select the position with the largest probability",
        "done: report the pointed index",
    ],
};

export default module;
