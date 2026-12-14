/**
 * matching-networks.ts - Matching Networks for Few-Shot Learning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Matching Networks classify a query by comparing it with a small labeled
 * support set. Each support example gets a cosine similarity to the query,
 * the similarities are turned into a softmax attention over the support, and
 * the prediction is the attention-weighted sum of the support labels. It is
 * a differentiable nearest-neighbor rule: with a low temperature it behaves
 * like picking the closest example, and with a high temperature it averages
 * many of them.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * d) for n support examples of dimension d
 *   Space: O(n) for the attention weights
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Support examples and the query are drawn as points in the plane.
 *   - The query is the pivot; each support point is labeled with its class.
 *   - Meta carries the cosine similarities, the attention, and the class scores.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Example {
    x: [number, number];
    y: number;
}

interface MatchingInput {
    support?: Example[];
    query?: [number, number];
    temperature?: number;
    classes?: number;
}

const DEFAULTS: Required<MatchingInput> = {
    support: [
        { x: [1, 0], y: 0 },
        { x: [0.8, 0.2], y: 0 },
        { x: [0, 1], y: 1 },
        { x: [0.2, 0.9], y: 1 },
    ],
    query: [0.9, 0.1],
    temperature: 0.5,
    classes: 2,
};

function dot(a: [number, number], b: [number, number]): number {
    return a[0] * b[0] + a[1] * b[1];
}

function norm(a: [number, number]): number {
    return Math.sqrt(dot(a, a));
}

function cosine(a: [number, number], b: [number, number]): number {
    const denominator = norm(a) * norm(b);
    return denominator > 0 ? dot(a, b) / denominator : 0;
}

function softmax(values: number[]): number[] {
    const max = Math.max(...values);
    const exps = values.map((value) => Math.exp(value - max));
    const total = exps.reduce((a, b) => a + b, 0);
    return exps.map((value) => value / total);
}

function makeEntities(
    support: Example[],
    query: [number, number],
    attention: number[],
    best: number,
): VisualEntity[] {
    const entities: VisualEntity[] = support.map((example, index) => ({
        id: `support-${index}`,
        type: "node" as const,
        label: `class ${example.y}`,
        value: [example.x[0], example.x[1]],
        state: (index === best ? "highlight" : "visited") as EntityState,
        x: example.x[0] * 40,
        y: example.x[1] * 40,
        width: 0,
        height: 0,
        metadata: { index, class: example.y, attention: attention[index] ?? 0 },
    }));
    entities.push({
        id: "query",
        type: "node" as const,
        label: "query",
        value: [query[0], query[1]],
        state: "pivot",
        x: query[0] * 40,
        y: query[1] * 40,
        width: 0,
        height: 0,
        metadata: { index: -1, class: -1, attention: 0 },
    });
    return entities;
}

/** The Matching Networks generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MatchingInput | null) ?? {};
    const support = task.support ?? DEFAULTS.support;
    const query = task.query ?? DEFAULTS.query;
    const temperature = typeof task.temperature === "number" ? Math.max(1e-3, task.temperature) : DEFAULTS.temperature;
    const classes = typeof task.classes === "number" ? Math.max(1, Math.floor(task.classes)) : DEFAULTS.classes;

    const cosines = new Array<number>(support.length).fill(0);
    const attention = new Array<number>(support.length).fill(0);
    const classScores = new Array<number>(classes).fill(0);
    let best = -1;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeEntities(support, query, attention, best),
        edges: [],
        description: `Matching Networks with ${support.length} support examples, ${classes} classes, temperature ${temperature}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { support: support.length, classes, temperature, cosines: [], attention: [], classScores: [] },
    };
    step += 1;

    for (let i = 0; i < support.length; i += 1) {
        cosines[i] = cosine(query, support[i]!.x);
        yield {
            stepNumber: step,
            entities: makeEntities(support, query, attention, i),
            edges: [],
            description: `Cosine similarity between the query and support ${i}: ${cosines[i]!.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { support: support.length, classes, temperature, cosines: [...cosines], attention: [], classScores: [] },
        };
        step += 1;
    }

    const logits = cosines.map((value) => value / temperature);
    const exps = logits.map((value) => Math.exp(value - Math.max(...logits)));
    yield {
        stepNumber: step,
        entities: makeEntities(support, query, attention, -1),
        edges: [],
        description: `Exponentiate the scaled similarities: ${exps.map((v) => v.toFixed(3)).join(", ")}.`,
        codeLineNumber: 2,
        layout: "point",
        meta: { support: support.length, classes, temperature, cosines: [...cosines], logits, attention: [], classScores: [] },
    };
    step += 1;

    const normalized = softmax(logits);
    for (let i = 0; i < support.length; i += 1) attention[i] = normalized[i] ?? 0;
    yield {
        stepNumber: step,
        entities: makeEntities(support, query, attention, -1),
        edges: [],
        description: `Normalize into attention weights summing to ${attention.reduce((a, b) => a + b, 0).toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { support: support.length, classes, temperature, cosines: [...cosines], logits, attention: [...attention], classScores: [] },
    };
    step += 1;

    for (let i = 0; i < support.length; i += 1) {
        classScores[support[i]!.y] = (classScores[support[i]!.y] ?? 0) + (attention[i] ?? 0);
    }
    yield {
        stepNumber: step,
        entities: makeEntities(support, query, attention, -1),
        edges: [],
        description: `Combine one-hot labels with attention: ${classScores.map((v) => v.toFixed(4)).join(", ")}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { support: support.length, classes, temperature, cosines: [...cosines], logits, attention: [...attention], classScores: [...classScores] },
    };
    step += 1;

    best = 0;
    for (let c = 1; c < classes; c += 1) {
        if ((classScores[c] ?? 0) > (classScores[best] ?? 0)) best = c;
    }
    yield {
        stepNumber: step,
        entities: makeEntities(support, query, attention, -1),
        edges: [],
        description: `Argmax over class scores predicts class ${best}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { support: support.length, classes, temperature, cosines: [...cosines], logits, attention: [...attention], classScores: [...classScores], prediction: best },
    };
    step += 1;

    const closest = attention.indexOf(Math.max(...attention));
    yield {
        stepNumber: step,
        entities: makeEntities(support, query, attention, closest),
        edges: [],
        description: `Done: predicted class ${best}; strongest support is example ${closest}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { support: support.length, classes, temperature, cosines: [...cosines], logits, attention: [...attention], classScores: [...classScores], prediction: best, done: true },
    };
}

/** The Matching Networks module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Given a handful of labeled examples and a new query, the natural thing is to look at which examples resemble the query and copy their labels, weighted by resemblance. Matching Networks makes that precise with cosine similarity and a softmax, so the whole rule is differentiable and can be tuned end to end. The temperature decides whether the model trusts the single closest example or blends several.",
        invariants: [
            "Every attention weight is nonnegative and the weights sum to one.",
            "The class scores are a convex combination of the one-hot support labels, so they also sum to one.",
            "Rescaling all similarities by the same temperature does not change their order.",
        ],
        correctness:
            "Softmax of the scaled cosines is exactly the Gibbs distribution over support examples with energies equal to negative similarity, so the weight of an example increases with its similarity to the query. The class score for a label is the total attention on examples carrying that label, which is a probability distribution over classes. Taking the argmax returns the most probable label under that attention, and with temperature tending to zero the attention concentrates on the nearest example, recovering nearest-neighbor classification.",
        complexityRationale:
            "Each cosine costs one dot product of dimension d, so all n support comparisons cost O(n d). The softmax and the label combination are O(n + c), and the attention array is the only extra storage, O(n).",
        uses: [
            "Few-shot image classification from a handful of labeled examples",
            "Metric-based meta-learning and rapid task adaptation",
            "Retrieval-augmented prediction where evidence is a labeled set",
        ],
        references: [
            "Vinyals, Blundell, Lillicrap, Kavukcuoglu, and Wierstra, Matching Networks for One Shot Learning, NIPS 2016",
            "Snell, Swersky, and Zemel, Prototypical Networks for Few-shot Learning, NIPS 2017",
        ],
        workedExample:
            "With support points near the x-axis labeled 0 and near the y-axis labeled 1, and a query near the x-axis, the cosines to the class-0 points are close to one while the others are small. A temperature of 0.5 sharpens the softmax so class 0 receives most of the attention and is predicted.",
    },
    id: "matching-networks",
    name: "Matching Networks",
    category: "ml-ai",
    complexity: { time: "O(n * d)", space: "O(n)" },
    defaultInput: {
        support: [
            { x: [1, 0], y: 0 },
            { x: [0.8, 0.2], y: 0 },
            { x: [0, 1], y: 1 },
            { x: [0.2, 0.9], y: 1 },
        ],
        query: [0.9, 0.1],
        temperature: 0.5,
        classes: 2,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the labeled support set and the query",
        "for each support example compute its cosine similarity to the query",
        "exponentiate the similarities after dividing by temperature",
        "normalize them into attention weights",
        "combine the support labels using the weights",
        "pick the class with the largest combined score",
        "done: report the attention weights and the predicted class",
    ],
};

export default module;
