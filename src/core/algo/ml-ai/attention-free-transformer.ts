/**
 * attention-free-transformer.ts - Attention Free Transformer (AFT)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * AFT replaces the pairwise query-key dot product of standard attention with a
 * learned position bias added to each key. For a query at position t the output
 * is a sigmoid gate on the query times a weighted average of the values, where
 * the weight of value t' is exp(key[t'] + bias[t' - t]). Restricting the window
 * to a fixed radius gives AFT-local, which needs no T x T score matrix: every
 * position aggregates a handful of neighbors instead.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * window) for T tokens and a window of w positions
 *   Space: O(T) for the token vectors and the outputs
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each token is a bar whose height encodes the magnitude of its value.
 *   - The query token is the pivot; keys inside the window are compared.
 *   - The key with the largest weight is active; finished tokens are sorted.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Token {
    q: number;
    k: number;
    v: number;
}

function sigmoid(x: number): number {
    return 1 / (1 + Math.exp(-x));
}

/** Build the token bars for one query, marking the window and the best key. */
function makeBars(
    tokens: Token[],
    outputs: Array<number | null>,
    query: number,
    window: Set<number>,
    best: number,
    weights: Map<number, number>,
): VisualEntity[] {
    return tokens.map((token, index) => {
        let state: EntityState = "idle";
        if (index === query) state = "pivot";
        else if (window.has(index)) state = index === best ? "active" : "comparing";
        if (outputs[index] !== null) state = "sorted";
        return {
            id: `token-${index}`,
            type: "bar" as const,
            label:
                outputs[index] !== null
                    ? `y ${(outputs[index] as number).toFixed(2)}`
                    : `v ${token.v.toFixed(2)}`,
            value: token.v,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: Math.max(8, Math.abs(token.v) * 30),
            metadata: {
                index,
                q: token.q,
                k: token.k,
                v: token.v,
                weight: weights.get(index) ?? 0,
            },
        };
    });
}

/** The AFT-local generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { tokens?: Token[]; radius?: number; bias?: number[] } | null) ?? {};
    const tokens: Token[] = task.tokens ?? [
        { q: 0.5, k: 0.2, v: 1.0 },
        { q: -0.3, k: 0.8, v: -0.5 },
        { q: 0.1, k: -0.4, v: 0.7 },
        { q: 0.9, k: 0.6, v: 1.3 },
        { q: -0.6, k: 0.1, v: -0.9 },
        { q: 0.4, k: -0.2, v: 0.4 },
    ];
    const radius =
        typeof task.radius === "number" && task.radius >= 0
            ? Math.min(64, Math.floor(task.radius))
            : 2;
    const bias =
        Array.isArray(task.bias) && task.bias.length === 2 * radius + 1
            ? task.bias.map(Number)
            : Array.from({ length: 2 * radius + 1 }, (_, i) => -0.05 * Math.abs(i - radius));
    const biasAt = (offset: number): number => bias[offset + radius] ?? 0;
    const count = tokens.length;
    const outputs: Array<number | null> = tokens.map(() => null);
    const done = (): number[] => outputs.map((value) => value ?? 0);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(tokens, outputs, -1, new Set(), -1, new Map()),
        edges: [],
        description: `Read ${count} tokens with window radius ${radius}; the relative position bias has ${bias.length} entries.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { tokenCount: count, radius, outputs: done(), weights: [] },
    };
    step += 1;

    for (let t = 0; t < count; t += 1) {
        yield {
            stepNumber: step,
            entities: makeBars(tokens, outputs, t, new Set(), -1, new Map()),
            edges: [],
            description: `Query position ${t}: gather keys within ${radius} positions.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { tokenCount: count, t, radius, outputs: done(), weights: [] },
        };
        step += 1;

        const window: number[] = [];
        for (let tp = Math.max(0, t - radius); tp <= Math.min(count - 1, t + radius); tp += 1)
            window.push(tp);
        const windowSet = new Set(window);
        yield {
            stepNumber: step,
            entities: makeBars(tokens, outputs, t, windowSet, -1, new Map()),
            edges: [],
            description: `The window for query ${t} covers positions ${window.join(", ")}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { tokenCount: count, t, window: [...window], outputs: done(), weights: [] },
        };
        step += 1;

        const weights = new Map<number, number>();
        let numerator = 0;
        let denominator = 0;
        for (const tp of window) {
            yield {
                stepNumber: step,
                entities: makeBars(tokens, outputs, t, windowSet, -1, weights),
                edges: [],
                description: `Visit key position ${tp} in the window of query ${t}.`,
                codeLineNumber: 3,
                layout: "array",
                meta: {
                    tokenCount: count,
                    t,
                    offset: tp - t,
                    numerator,
                    denominator,
                    outputs: done(),
                    weights: [...weights.entries()].sort((a, b) => a[0] - b[0]),
                },
            };
            step += 1;

            const weight = Math.exp(tokens[tp]!.k + biasAt(tp - t));
            weights.set(tp, weight);
            const best = [...weights.entries()].reduce(
                (acc, entry) => (entry[1] > acc[1] ? entry : acc),
                [-1, -Infinity] as [number, number],
            )[0];
            yield {
                stepNumber: step,
                entities: makeBars(tokens, outputs, t, windowSet, best, weights),
                edges: [],
                description: `Weight for key ${tp}: exp(k ${tokens[tp]!.k.toFixed(2)} + bias ${biasAt(tp - t).toFixed(2)}) = ${weight.toFixed(4)}.`,
                codeLineNumber: 4,
                layout: "array",
                meta: {
                    tokenCount: count,
                    t,
                    offset: tp - t,
                    weight,
                    numerator,
                    denominator,
                    outputs: done(),
                    weights: [...weights.entries()].sort((a, b) => a[0] - b[0]),
                },
            };
            step += 1;

            numerator += weight * tokens[tp]!.v;
            denominator += weight;
            yield {
                stepNumber: step,
                entities: makeBars(tokens, outputs, t, windowSet, best, weights),
                edges: [],
                description: `Accumulate: numerator ${numerator.toFixed(4)}, denominator ${denominator.toFixed(4)}.`,
                codeLineNumber: 5,
                layout: "array",
                meta: {
                    tokenCount: count,
                    t,
                    numerator,
                    denominator,
                    outputs: done(),
                    weights: [...weights.entries()].sort((a, b) => a[0] - b[0]),
                },
            };
            step += 1;
        }

        outputs[t] = sigmoid(tokens[t]!.q) * (denominator > 0 ? numerator / denominator : 0);
        yield {
            stepNumber: step,
            entities: makeBars(tokens, outputs, t, windowSet, -1, weights),
            edges: [],
            description: `Output y[${t}] = sigmoid(q) * numerator / denominator = ${(outputs[t] as number).toFixed(4)}.`,
            codeLineNumber: 6,
            layout: "array",
            meta: {
                tokenCount: count,
                t,
                numerator,
                denominator,
                output: outputs[t],
                outputs: done(),
                weights: [...weights.entries()].sort((a, b) => a[0] - b[0]),
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(tokens, outputs, -1, new Set(), -1, new Map()),
        edges: [],
        description: `Done: the output sequence is [${outputs.map((value) => (value as number).toFixed(3)).join(", ")}].`,
        codeLineNumber: 7,
        layout: "array",
        meta: { tokenCount: count, radius, outputs: done(), final: true },
    };
}

/** The AFT-local module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Standard attention compares every query with every key through a dot product. AFT drops that product: each key carries a learned bias for its distance from the query, and the query only gates the final average through a sigmoid. The result is an average of values weighted by key strength and proximity, which is cheap because no score matrix is ever formed.",
        invariants: [
            "The weights inside a window are positive and their sum is the denominator.",
            "Each output is bounded by the sigmoid of its query times the largest absolute value in the window.",
            "Only positions within the window radius contribute to a query.",
        ],
        correctness:
            "For a fixed query the output is a convex combination of the windowed values scaled by sigmoid(q), because the weights are normalized by their own sum. This is exactly the AFT-local definition with a relative position bias, so accumulating numerator and denominator reproduces it term by term.",
        complexityRationale:
            "Each query touches at most 2r + 1 keys, so T queries cost O(T * r) scalar work. Storing the token vectors, the weights of one window, and the outputs uses O(T) space; no pairwise matrix is allocated.",
        uses: [
            "Efficient sequence models where memory should stay linear in length",
            "Vision backbones that mix local patches without a score matrix",
            "Streaming or long-context settings with a bounded attention window",
        ],
        references: [
            "Zhai, Zhang, Chen, and He, An Attention Free Transformer, 2021",
            "Vaswani et al., Attention Is All You Need, 2017",
        ],
        workedExample:
            "With three tokens and radius one, query position one averages the values at positions zero, one, and two using exp(k + bias) weights. If all keys are equal and the bias is zero, the output is sigmoid(q) times the plain mean of the three values.",
    },
    id: "attention-free-transformer",
    name: "Attention Free Transformer",
    category: "ml-ai",
    complexity: { time: "O(T * window)", space: "O(T)" },
    defaultInput: {
        tokens: [
            { q: 0.5, k: 0.2, v: 1.0 },
            { q: -0.3, k: 0.8, v: -0.5 },
            { q: 0.1, k: -0.4, v: 0.7 },
            { q: 0.9, k: 0.6, v: 1.3 },
            { q: -0.6, k: 0.1, v: -0.9 },
            { q: 0.4, k: -0.2, v: 0.4 },
        ],
        radius: 2,
        bias: [-0.15, -0.05, 0, -0.05, -0.15],
    },
    visualType: "array",
    run,
    pseudocode: [
        "read queries q, keys k, values v, relative biases w, and window radius r",
        "for each query position t",
        "  collect the key positions t' with |t' - t| <= r",
        "  for each key position t' in the window",
        "    weight a = exp(k[t'] + w[t' - t])",
        "    numerator += a * v[t']; denominator += a",
        "  output y[t] = sigmoid(q[t]) * numerator / denominator",
        "report the output sequence y",
    ],
};

export default module;
