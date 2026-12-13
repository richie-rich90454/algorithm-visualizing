/**
 * ranknet-pairwise-ranking.ts - RankNet Pairwise Ranking
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * RankNet learns a scoring function for search results or recommendations from
 * pairwise preferences. For two documents with different relevance, it predicts
 * the probability that the first outranks the second with a logistic function
 * of their score difference, then minimizes the cross-entropy against the true
 * preference. The gradient with respect to the weights is proportional to the
 * prediction error times the difference of the two feature vectors.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(epochs * pairs * features)
 *   Space: O(documents * features) for the data
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each document is a bar whose value is its current score.
 *   - The compared pair is highlighted, and the pair loss is reported.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Doc {
    features: number[];
    relevance: number;
}

interface RankNetInput {
    docs?: Doc[];
    lr?: number;
    epochs?: number;
}

/** Logistic function, clamped to avoid overflow. */
function sigmoid(z: number): number {
    if (z >= 0) {
        const e = Math.exp(-z);
        return 1 / (1 + e);
    }
    const e = Math.exp(z);
    return e / (1 + e);
}

/** Dot product of two vectors. */
function dot(a: number[], b: number[]): number {
    let sum = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) sum += (a[i] ?? 0) * (b[i] ?? 0);
    return sum;
}

/** Build document bars from scores with per-document states. */
function makeBars(
    docs: Doc[],
    scores: number[],
    states: Map<number, EntityState>,
): VisualEntity[] {
    return docs.map((doc, i) => ({
        id: `doc-${i}`,
        type: "bar" as const,
        label: `r${doc.relevance} s=${(scores[i] ?? 0).toFixed(3)}`,
        value: scores[i] ?? 0,
        state: states.get(i) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index: i, relevance: doc.relevance, score: scores[i] ?? 0 },
    }));
}

/** The RankNet generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RankNetInput | null) ?? {};
    const docs: Doc[] = Array.isArray(task.docs)
        ? task.docs.map((doc) => ({ features: doc.features.slice(), relevance: doc.relevance }))
        : [
              { features: [1, 0], relevance: 3 },
              { features: [0.8, 0.2], relevance: 2 },
              { features: [0.2, 0.8], relevance: 1 },
              { features: [0, 1], relevance: 0 },
          ];
    const lr = typeof task.lr === "number" ? task.lr : 0.1;
    const epochs = typeof task.epochs === "number" ? Math.max(1, task.epochs) : 5;
    const dim = Math.max(1, ...docs.map((doc) => doc.features.length));
    const w = Array.from({ length: dim }, () => 0);

    const scoreAll = (): number[] => docs.map((doc) => dot(w, doc.features));

    let step = 0;
    let scores = scoreAll();
    yield {
        stepNumber: step,
        entities: makeBars(docs, scores, new Map()),
        edges: [],
        description: `Initialize weights to zero, so every document scores ${scores[0]?.toFixed(3) ?? "0"}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { w: w.slice(), scores: scores.slice() },
    };
    step += 1;

    const epochLosses: number[] = [];
    for (let epoch = 0; epoch < epochs; epoch += 1) {
        scores = scoreAll();
        yield {
            stepNumber: step,
            entities: makeBars(docs, scores, new Map()),
            edges: [],
            description: `Epoch ${epoch + 1} of ${epochs}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { epoch: epoch + 1, w: w.slice(), scores: scores.slice() },
        };
        step += 1;

        let epochLoss = 0;
        for (let i = 0; i < docs.length; i += 1) {
            for (let j = i + 1; j < docs.length; j += 1) {
                const relI = docs[i]?.relevance ?? 0;
                const relJ = docs[j]?.relevance ?? 0;
                if (relI === relJ) continue;

                const si = scores[i] ?? 0;
                const sj = scores[j] ?? 0;
                const p = Math.min(1 - 1e-12, Math.max(1e-12, sigmoid(si - sj)));
                const pairStates = new Map<number, EntityState>([
                    [i, "active"],
                    [j, "comparing"],
                ]);
                yield {
                    stepNumber: step,
                    entities: makeBars(docs, scores, pairStates),
                    edges: [],
                    description: `Pair (${i}, ${j}): score gap ${(si - sj).toFixed(3)} gives P(i beats j) = ${p.toFixed(4)}.`,
                    codeLineNumber: 2,
                    layout: "array",
                    meta: { epoch: epoch + 1, i, j, p, si, sj },
                };
                step += 1;

                const target = relI > relJ ? 1 : 0;
                yield {
                    stepNumber: step,
                    entities: makeBars(docs, scores, pairStates),
                    edges: [],
                    description: `Target is ${target}: document ${target === 1 ? i : j} is the more relevant one.`,
                    codeLineNumber: 3,
                    layout: "array",
                    meta: { epoch: epoch + 1, i, j, p, target },
                };
                step += 1;

                const pairLoss = -(target * Math.log(p) + (1 - target) * Math.log(1 - p));
                epochLoss += pairLoss;
                yield {
                    stepNumber: step,
                    entities: makeBars(docs, scores, pairStates),
                    edges: [],
                    description: `Cross-entropy loss for this pair is ${pairLoss.toFixed(4)}.`,
                    codeLineNumber: 4,
                    layout: "array",
                    meta: { epoch: epoch + 1, i, j, p, target, pairLoss },
                };
                step += 1;

                const error = p - target;
                const xi = docs[i]?.features ?? [];
                const xj = docs[j]?.features ?? [];
                for (let k = 0; k < dim; k += 1) {
                    w[k] = (w[k] ?? 0) - lr * error * ((xi[k] ?? 0) - (xj[k] ?? 0));
                }
                scores = scoreAll();
                const updateStates = new Map<number, EntityState>([
                    [i, "swapped"],
                    [j, "swapped"],
                ]);
                yield {
                    stepNumber: step,
                    entities: makeBars(docs, scores, updateStates),
                    edges: [],
                    description: `Gradient step with error ${error.toFixed(4)} moves the weights to (${w.map((v) => v.toFixed(3)).join(", ")}).`,
                    codeLineNumber: 5,
                    layout: "array",
                    meta: { epoch: epoch + 1, i, j, error, w: w.slice(), scores: scores.slice() },
                };
                step += 1;
            }
        }
        epochLosses.push(epochLoss);
    }

    scores = scoreAll();
    const ranking = docs
        .map((_, i) => i)
        .sort((a, b) => (scores[b] ?? 0) - (scores[a] ?? 0));
    let correct = 0;
    let total = 0;
    for (let i = 0; i < docs.length; i += 1) {
        for (let j = i + 1; j < docs.length; j += 1) {
            const relI = docs[i]?.relevance ?? 0;
            const relJ = docs[j]?.relevance ?? 0;
            if (relI === relJ) continue;
            total += 1;
            const predicted = (scores[i] ?? 0) > (scores[j] ?? 0);
            if (predicted === (relI > relJ)) correct += 1;
        }
    }
    const accuracy = total === 0 ? 1 : correct / total;

    yield {
        stepNumber: step,
        entities: makeBars(docs, scores, new Map(docs.map((_, i) => [i, "sorted" as EntityState]))),
        edges: [],
        description: `Finished: ranking (${ranking.join(", ")}) with pairwise accuracy ${(accuracy * 100).toFixed(1)} percent.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { w: w.slice(), scores: scores.slice(), ranking, accuracy, epochLosses },
    };
}

/** The RankNet module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of predicting each document's relevance in isolation, RankNet looks at pairs and asks which one should come first. A logistic function turns the score gap into a probability, and the model is nudged so that this probability matches the true preference. Learning from pairs directly targets the ordering that a ranking system is judged on.",
        invariants: [
            "The predicted probability is one half whenever the two scores are equal.",
            "The gradient of the pairwise cross-entropy is the prediction error times the feature difference.",
            "A weight update can never increase the loss for the pair that produced it when the step size is small enough.",
        ],
        correctness:
            "The pairwise cross-entropy is convex in the score difference, and the score difference is linear in the weights, so the composition is convex in the weights. Gradient descent therefore converges to a global minimum of the summed pairwise objective for a fixed step size that is small enough. At a minimum, no pair with a strict preference can be reordered without raising the loss.",
        complexityRationale:
            "Every epoch visits each unordered pair once and touches the feature dimension on an update, giving time proportional to epochs times pairs times features. The documents and their feature vectors are the only stored data.",
        uses: [
            "Learning to rank for search engines",
            "Recommendation systems trained on click preferences",
            "Pairwise preference models in crowdsourced labeling",
        ],
        references: [
            "Burges et al., Learning to Rank using Gradient Descent, 2005",
            "Herbrich, Graepel, and Obermayer, Large Margin Rank Boundaries, 2000",
        ],
        workedExample:
            "Two documents have feature vectors (1, 0) and (0, 1), the first is more relevant, and the weights are still zero. Both scores are zero, so the predicted probability is one half, the target is one, and the loss is ln 2. The error is minus one half, so the update increases the first weight and decreases the second, widening the gap in the right direction.",
    },
    id: "ranknet-pairwise-ranking",
    name: "RankNet Pairwise Ranking",
    category: "ml-ai",
    complexity: { time: "O(epochs * pairs * features)", space: "O(documents * features)" },
    defaultInput: {
        docs: [
            { features: [1, 0], relevance: 3 },
            { features: [0.8, 0.2], relevance: 2 },
            { features: [0.2, 0.8], relevance: 1 },
            { features: [0, 1], relevance: 0 },
        ],
        lr: 0.1,
        epochs: 5,
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the weights and score every document",
        "for each training epoch",
        "  for each pair of documents with different relevance",
        "    compute the score difference and the predicted probability",
        "    set the target to 1 when the first document is more relevant",
        "    accumulate the pair loss and update the weights along the negative gradient",
        "done: report the final ranking and pairwise accuracy",
    ],
};

export default module;
