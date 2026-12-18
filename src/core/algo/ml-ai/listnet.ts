/**
 * listnet.ts - ListNet Listwise Learning to Rank
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * ListNet treats a whole ranked list as one example. A linear scorer turns
 * each document's features into a score, and both the scores and the relevance
 * grades are converted into probability distributions with a softmax. The loss
 * is the cross-entropy between the grade distribution and the score
 * distribution, and its gradient with respect to a score is simply the
 * predicted probability minus the target probability.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * documents * features)
 *   Space: O(documents * features)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per document, labeled with its score.
 *   - The highest-scoring document is sorted; the rest stay idle.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Document {
    features: [number, number];
    grade: number;
}

interface ListNetInput {
    documents?: Document[];
    steps?: number;
    learningRate?: number;
    seed?: number;
}

/** Deterministic 32-bit pseudo-random generator (mulberry32). */
function mulberry32(seed: number) {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let value = state;
        value = Math.imul(value ^ (value >>> 15), value | 1);
        value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

function softmax(values: number[]): number[] {
    if (values.length === 0) {
        return [];
    }
    const max = Math.max(...values);
    const exps = values.map((value) => Math.exp(value - max));
    const total = exps.reduce((sum, value) => sum + value, 0);
    return exps.map((value) => value / total);
}

function makeBars(documents: Document[], scores: number[]): VisualEntity[] {
    const top = scores.reduce(
        (best, value, index) => (value > (scores[best] ?? -Infinity) ? index : best),
        0,
    );
    return documents.map((document, index) => {
        const score = scores[index] ?? 0;
        let state: EntityState = "idle";
        if (index === top) {
            state = "sorted";
        }
        if (document.grade >= 2) {
            state = index === top ? "sorted" : "highlight";
        }
        return {
            id: `doc-${index}`,
            type: "bar",
            label: `${score.toFixed(2)} g${document.grade}`,
            value: score,
            state,
            x: index * 70,
            y: 0,
            width: 50,
            height: Math.abs(score) * 60 + 4,
            metadata: { index, grade: document.grade, score },
        };
    });
}

/** The ListNet generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ListNetInput | null) ?? {};
    const documents: Document[] = task.documents ?? [
        { features: [1, 0], grade: 2 },
        { features: [0.8, 0.2], grade: 1 },
        { features: [0.1, 1], grade: 0 },
        { features: [-1, 0.5], grade: 0 },
        { features: [0.5, 0.5], grade: 1 },
    ];
    // shortcut: steps capped at 200 to bound the frame count, raise for longer training runs
    const steps = Math.min(
        200,
        Math.max(1, typeof task.steps === "number" ? Math.floor(task.steps) : 12),
    );
    const learningRate = typeof task.learningRate === "number" ? task.learningRate : 0.5;
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 7;
    const random = mulberry32(seed);

    const weights: number[] = [(random() * 2 - 1) * 0.5, (random() * 2 - 1) * 0.5];
    const grades = documents.map((document) => document.grade);
    const target = softmax(grades);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(
            documents,
            documents.map((_document) => 0),
        ),
        edges: [],
        description: `Initialize the scoring weights to [${weights.map((value) => value.toFixed(3)).join(", ")}] with seed ${seed}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { weights: [...weights], seed },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(
            documents,
            documents.map((_document) => 0),
        ),
        edges: [],
        description: `One training query with ${documents.length} documents and grades [${grades.join(", ")}].`,
        codeLineNumber: 1,
        layout: "array",
        meta: { weights: [...weights], target },
    };
    step += 1;

    for (let round = 0; round < steps; round += 1) {
        const scores = documents.map(
            (document) => weights[0]! * document.features[0] + weights[1]! * document.features[1],
        );
        yield {
            stepNumber: step,
            entities: makeBars(documents, scores),
            edges: [],
            description: `Step ${round + 1}: scores [${scores.map((value) => value.toFixed(3)).join(", ")}].`,
            codeLineNumber: 2,
            layout: "array",
            meta: { weights: [...weights], scores },
        };
        step += 1;

        const predicted = softmax(scores);
        yield {
            stepNumber: step,
            entities: makeBars(documents, predicted),
            edges: [],
            description: `Score distribution [${predicted.map((value) => value.toFixed(3)).join(", ")}].`,
            codeLineNumber: 3,
            layout: "array",
            meta: { weights: [...weights], scores, predicted },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(documents, target),
            edges: [],
            description: `Target distribution from grades [${target.map((value) => value.toFixed(3)).join(", ")}].`,
            codeLineNumber: 4,
            layout: "array",
            meta: { weights: [...weights], target },
        };
        step += 1;

        const loss = -target.reduce(
            (sum, value, index) => sum + value * Math.log(Math.max(1e-12, predicted[index]!)),
            0,
        );
        yield {
            stepNumber: step,
            entities: makeBars(documents, predicted),
            edges: [],
            description: `Cross-entropy loss ${loss.toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { weights: [...weights], scores, predicted, loss },
        };
        step += 1;

        for (let feature = 0; feature < 2; feature += 1) {
            let gradient = 0;
            for (let index = 0; index < documents.length; index += 1) {
                gradient +=
                    (predicted[index]! - target[index]!) * documents[index]!.features[feature]!;
            }
            weights[feature] = weights[feature]! - learningRate * gradient;
        }
        yield {
            stepNumber: step,
            entities: makeBars(
                documents,
                documents.map(
                    (document) =>
                        weights[0]! * document.features[0] + weights[1]! * document.features[1],
                ),
            ),
            edges: [],
            description: `Weights move to [${weights.map((value) => value.toFixed(3)).join(", ")}].`,
            codeLineNumber: 5,
            layout: "array",
            meta: { weights: [...weights] },
        };
        step += 1;
    }

    const finalScores = documents.map(
        (document) => weights[0]! * document.features[0] + weights[1]! * document.features[1],
    );
    const ranking = finalScores
        .map((score, index) => ({ score, index }))
        .sort((a, b) => b.score - a.score || a.index - b.index)
        .map((entry) => entry.index);
    yield {
        stepNumber: step,
        entities: makeBars(documents, finalScores),
        edges: [],
        description: `Done: final ranking [${ranking.join(", ")}] with weights [${weights.map((value) => value.toFixed(3)).join(", ")}].`,
        codeLineNumber: 6,
        layout: "array",
        meta: { weights: [...weights], scores: finalScores, ranking },
    };
}

/** The ListNet module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Pointwise ranking treats each document as an independent classification, but what matters is the order of the whole list. ListNet compares two distributions over permutations: one implied by the relevance grades and one implied by the model scores. Minimizing their cross-entropy pushes the predicted distribution toward the grade distribution, which improves the list as a whole.",
        invariants: [
            "Both the score distribution and the target distribution are probability vectors that sum to one.",
            "The cross-entropy is nonnegative and equals zero only when the two distributions coincide.",
            "The gradient with respect to a score is the predicted probability minus the target probability.",
        ],
        correctness:
            "The softmax map is smooth and its outputs sum to one, and the cross-entropy between two probability vectors is minimized exactly when they are equal. Its derivative with respect to a score is p minus q, so the chain rule gives the weight gradient as the sum over documents of (p minus q) times the feature vector. Gradient descent therefore decreases the loss for a small enough step.",
        complexityRationale:
            "Each step computes one score and one softmax entry per document and updates each of the f features with a sum over documents, costing O(documents * features). The document feature matrix is the only sizable storage, O(documents * features).",
        uses: [
            "Web search ranking from graded relevance judgments",
            "Recommendation re-ranking with implicit feedback",
            "Any listwise objective with a differentiable scorer",
        ],
        references: [
            "Cao, Qin, Liu, Tsai, and Li, Learning to Rank: From Pairwise Approach to Listwise Approach, ICML 2007",
            "Xia, Liu, Wang, Zhang, and Li, Listwise Approach to Learning to Rank: Theory and Algorithm, ICML 2008",
        ],
        workedExample:
            "Three documents have grades 2, 1, and 0, so the target distribution is about (0.67, 0.24, 0.09). If the scorer currently predicts (0.5, 0.3, 0.2), the loss is about 0.62 and the gradient pushes the top document's score up while pushing the last one down.",
    },
    id: "listnet",
    name: "ListNet",
    category: "ml-ai",
    complexity: { time: "O(steps * documents * features)", space: "O(documents * features)" },
    defaultInput: {
        documents: [
            { features: [1, 0], grade: 2 },
            { features: [0.8, 0.2], grade: 1 },
            { features: [0.1, 1], grade: 0 },
            { features: [-1, 0.5], grade: 0 },
            { features: [0.5, 0.5], grade: 1 },
        ],
        steps: 12,
        learningRate: 0.5,
        seed: 7,
    },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the scoring weights",
        "for each training query",
        "compute a score for every document",
        "turn scores into a probability distribution",
        "turn relevance labels into a target distribution",
        "compute the cross-entropy loss and move the weights along the negative gradient",
        "done: report the final ranking",
    ],
};

export default module;
