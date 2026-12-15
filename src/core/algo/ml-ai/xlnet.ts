/**
 * xlnet.ts - XLNet Permutation Language Modeling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Autoregressive models factor a sentence left to right, and masked models
 * predict several tokens independently, but neither captures all pairwise
 * dependencies. XLNet samples a permutation of the token positions and then
 * predicts each token from the ones that precede it in that permutation, so
 * every token can see context on both sides while the objective stays
 * autoregressive. Two attention streams make this work: the content stream
 * sees a token itself, while the query stream sees only the tokens already
 * predicted. This module runs a one-dimensional toy version of that scheme
 * with seeded permutations and a softmax predictor.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T^2) for T tokens, from the attention and the prediction softmax
 *   Space: O(T) for the masks, weights, and scores
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Tokens are characters in their original order.
 *   - Predicted tokens are green, the current token is yellow.
 *   - Context tokens are blue in the query mask and purple in the content mask.
 *   - meta carries the permutation, attention weights, and log-likelihood.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface XlnetInput {
    tokens?: string[];
    seed?: number;
}

/** Deterministic 32-bit generator used for the permutation. */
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

/** Seeded Fisher-Yates permutation of the indices 0 through n - 1. */
export function shuffleIndices(n: number, seed: number): number[] {
    const order = Array.from({ length: n }, (_, i) => i);
    const rng = makeRng(seed);
    for (let i = n - 1; i > 0; i -= 1) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = order[i]!;
        order[i] = order[j]!;
        order[j] = tmp;
    }
    return order;
}

/** Deterministic toy embedding of a token string into a positive scalar. */
export function tokenValue(token: string): number {
    let hash = 2166136261;
    for (const ch of token) {
        hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619) >>> 0;
    }
    return 0.2 + (hash % 1300) / 1000;
}

/** Numerically stable softmax. */
export function softmax(scores: number[]): number[] {
    if (scores.length === 0) {
        return [];
    }
    const max = Math.max(...scores);
    const exps = scores.map((score) => Math.exp(score - max));
    const total = exps.reduce((sum, value) => sum + value, 0);
    return exps.map((value) => value / total);
}

function makeTokens(tokens: string[], states: Map<number, EntityState>): VisualEntity[] {
    return tokens.map((token, index) => ({
        id: `token-${index}`,
        type: "character" as const,
        label: token,
        value: token,
        state: states.get(index) ?? "idle",
        x: index * 48,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value: tokenValue(token) },
    }));
}

/** The XLNet generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as XlnetInput | null) ?? {};
    const tokens =
        Array.isArray(task.tokens) && task.tokens.length >= 2
            ? task.tokens.map((token) => String(token))
            : ["A", "B", "C", "D", "E"];
    const seed = typeof task.seed === "number" ? task.seed : 7;
    const values = tokens.map(tokenValue);
    const permutation = shuffleIndices(tokens.length, seed);

    let logLikelihood = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeTokens(tokens, new Map()),
        edges: [],
        description: `Permutation language modeling over ${tokens.length} tokens with seed ${seed}.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { permutation: [...permutation], tokenValues: [...values], logLikelihood, step: -1 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeTokens(tokens, new Map()),
        edges: [],
        description: `Seeded permutation: ${permutation.join(" -> ")}.`,
        codeLineNumber: 1,
        layout: "text",
        meta: { permutation: [...permutation], tokenValues: [...values], logLikelihood, step: 0 },
    };
    step += 1;

    for (let t = 0; t < permutation.length; t += 1) {
        const j = permutation[t]!;
        const contentKeys = permutation.slice(0, t + 1);
        const queryKeys = permutation.slice(0, t);
        const predicted = new Set(permutation.slice(0, t));

        const orderStates = new Map<number, EntityState>();
        tokens.forEach((_, index) => {
            orderStates.set(index, predicted.has(index) ? "sorted" : index === j ? "comparing" : "idle");
        });
        yield {
            stepNumber: step,
            entities: makeTokens(tokens, orderStates),
            edges: [],
            description: `Step ${t + 1}: predict token ${j} after the ${t} earlier position(s).`,
            codeLineNumber: 2,
            layout: "text",
            meta: { permutation: [...permutation], tokenValues: [...values], logLikelihood, step: t, position: j },
        };
        step += 1;

        const contentStates = new Map<number, EntityState>();
        tokens.forEach((_, index) => {
            contentStates.set(index, index === j ? "active" : contentKeys.includes(index) ? "visited" : "idle");
        });
        yield {
            stepNumber: step,
            entities: makeTokens(tokens, contentStates),
            edges: [],
            description: `Content stream sees positions {${contentKeys.join(", ")}}, including token ${j} itself.`,
            codeLineNumber: 3,
            layout: "text",
            meta: { permutation: [...permutation], tokenValues: [...values], logLikelihood, step: t, contentKeys },
        };
        step += 1;

        const queryStates = new Map<number, EntityState>();
        tokens.forEach((_, index) => {
            queryStates.set(index, index === j ? "comparing" : queryKeys.includes(index) ? "path" : "idle");
        });
        yield {
            stepNumber: step,
            entities: makeTokens(tokens, queryStates),
            edges: [],
            description: `Query stream sees only {${queryKeys.join(", ") || "nothing"}}, so token ${j} is not visible to itself.`,
            codeLineNumber: 4,
            layout: "text",
            meta: { permutation: [...permutation], tokenValues: [...values], logLikelihood, step: t, queryKeys },
        };
        step += 1;

        const contentScores = contentKeys.map((k) => (values[k] ?? 0) * (values[j] ?? 0));
        const contentWeights = softmax(contentScores);
        const queryScores = queryKeys.map((k) => (values[k] ?? 0) * (values[j] ?? 0));
        const queryWeights = softmax(queryScores);
        const g = queryKeys.reduce((sum, k, index) => sum + (queryWeights[index] ?? 0) * (values[k] ?? 0), 0);
        const attentionStates = new Map<number, EntityState>();
        tokens.forEach((_, index) => {
            attentionStates.set(index, index === j ? "active" : queryKeys.includes(index) ? "comparing" : "idle");
        });
        yield {
            stepNumber: step,
            entities: makeTokens(tokens, attentionStates),
            edges: [],
            description: `Attention over the context: ${queryKeys.map((k, index) => `${k}:${(queryWeights[index] ?? 0).toFixed(3)}`).join(", ") || "empty"}, summary g = ${g.toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "text",
            meta: {
                permutation: [...permutation],
                tokenValues: [...values],
                logLikelihood,
                step: t,
                contentWeights,
                queryWeights,
                g,
            },
        };
        step += 1;

        const candidates = permutation.slice(t);
        const logits = candidates.map((c) => g * (values[c] ?? 0));
        const probs = softmax(logits);
        const trueIndex = candidates.indexOf(j);
        const pTrue = probs[trueIndex] ?? 1 / candidates.length;
        logLikelihood += Math.log(pTrue);
        const predictStates = new Map<number, EntityState>();
        tokens.forEach((_, index) => {
            predictStates.set(index, predicted.has(index) || index === j ? "sorted" : "idle");
        });
        yield {
            stepNumber: step,
            entities: makeTokens(tokens, predictStates),
            edges: [],
            description: `Token ${j}: predicted probability ${pTrue.toFixed(5)}, cumulative log-likelihood ${logLikelihood.toFixed(5)}.`,
            codeLineNumber: 6,
            layout: "text",
            meta: {
                permutation: [...permutation],
                tokenValues: [...values],
                logLikelihood,
                step: t,
                candidates,
                probabilities: probs,
                pTrue,
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeTokens(tokens, new Map(tokens.map((_, index) => [index, "sorted" as EntityState]))),
        edges: [],
        description: `Done: permutation ${permutation.join(" -> ")} with total log-likelihood ${logLikelihood.toFixed(5)}.`,
        codeLineNumber: 7,
        layout: "text",
        meta: { permutation: [...permutation], tokenValues: [...values], logLikelihood, step: permutation.length, done: true },
    };
}

/** The XLNet module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Left-to-right models can never condition on the future, and masked models pretend the missing tokens are independent. XLNet keeps the autoregressive product but chooses a random order, so each token is predicted from an arbitrary subset that can include both sides. The catch is that the token being predicted must not see itself, which is why a separate query stream carries the target position while the content stream carries the token values.",
        invariants: [
            "The permutation is a rearrangement of every position exactly once.",
            "At step t the content stream sees t + 1 positions and the query stream sees t.",
            "The query stream never includes the position being predicted.",
            "Each predicted probability lies between zero and one and the log-likelihood is their sum of logs.",
        ],
        correctness:
            "For any fixed permutation the chain rule gives p(tokens) as the product over positions of the conditional probability of a token given its predecessors in that order, so the objective is a valid likelihood regardless of the order chosen. Averaging over permutations therefore still targets the same joint distribution while exposing every token to bidirectional context. The two-stream masks implement exactly the required conditioning sets: the content stream may attend to the target for representation, but the query stream, which produces the prediction, excludes it. The softmax over the remaining candidates is normalized, so the reported probability is a genuine conditional probability of the toy model.",
        complexityRationale:
            "Each of the T steps computes scores against at most T visible positions and a softmax over at most T candidates, so the total is O(T^2). The permutation, masks, and weight vectors are each O(T).",
        uses: [
            "Pretraining language representations without a separate mask token",
            "Modeling long-range dependencies in both directions",
            "A teaching example of two-stream attention",
        ],
        references: [
            "Yang, Dai, Salakhutdinov, and Carbonell, XLNet: Generalized Autoregressive Pretraining for Language Understanding, NeurIPS, 2019",
            "Dai, Yang, Yang, Carbonell, Le, and Salakhutdinov, Transformer-XL: Attentive Language Models Beyond a Fixed-Length Context, ACL, 2019",
            "Bengio, Ducharme, and Vincent, A Neural Probabilistic Language Model, JMLR, 2003",
        ],
        workedExample:
            "With five tokens and the permutation 2, 0, 4, 1, 3, the first step predicts token 2 from an empty context, so g is zero and the candidate distribution is uniform. At the second step token 0 is predicted from token 2 alone, and the query attention puts all of its weight on that one context token. By the last step every other token is available and the true token usually receives the largest probability.",
    },
    id: "xlnet",
    name: "XLNet Permutation Language Modeling",
    category: "ml-ai",
    complexity: { time: "O(T^2)", space: "O(T)" },
    defaultInput: { tokens: ["A", "B", "C", "D", "E"], seed: 7 },
    visualType: "text",
    run,
    pseudocode: [
        "read the token sequence and the random seed",
        "shuffle the positions into a permutation with the seeded generator",
        "for each position j in the permutation order",
        "let the content stream see positions up to and including j",
        "let the query stream see only positions predicted before j",
        "compute attention scores over the visible content and softmax them",
        "predict token j and add its log probability to the objective",
        "done: report the permutation and the total log-likelihood",
    ],
};

export default module;
