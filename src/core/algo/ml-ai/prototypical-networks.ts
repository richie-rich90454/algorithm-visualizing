/**
 * prototypical-networks.ts - Prototypical Networks for Few-Shot Learning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each class in a small support set is summarized by its prototype, the mean
 * embedding of the support examples. A query is assigned the class of the
 * nearest prototype in squared Euclidean distance, and those negative
 * distances pass through a softmax to give class probabilities. Training
 * minimizes the negative log likelihood of the true query classes by gradient
 * descent on the embeddings themselves, so both the examples and the
 * prototypes move toward a configuration that separates the classes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * (S + Q) * K) for S support, Q query, K classes
 *   Space: O((S + Q) * d + K * d) for embeddings and prototypes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Nodes sit at their two-dimensional embeddings; support nodes carry
 *     their class, query nodes show the predicted class, and prototype nodes
 *     mark the class means.
 *   - Meta carries distances, probabilities, the loss, and the gradients.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ProtoInput {
    support?: number[][];
    supportLabels?: number[];
    query?: number[][];
    queryLabels?: number[];
    learningRate?: number;
    steps?: number;
}

/** Everything derived from one configuration of embeddings. */
export interface ProtoState {
    prototypes: number[][];
    distances: number[][];
    probabilities: number[][];
    loss: number;
    gradSupport: number[][];
    gradQuery: number[][];
}

/** Squared Euclidean distance between two points. */
function squaredDistance(a: number[], b: number[]): number {
    let total = 0;
    for (let i = 0; i < a.length; i += 1) {
        total += ((a[i] ?? 0) - (b[i] ?? 0)) ** 2;
    }
    return total;
}

/**
 * Forward pass plus analytic gradients of the episodic loss with respect to
 * every support and query embedding.
 */
export function evaluate(
    support: number[][],
    supportLabels: number[],
    query: number[][],
    queryLabels: number[],
    classCount: number,
): ProtoState {
    const prototypes = Array.from({ length: classCount }, () => [0, 0] as number[]);
    const counts = new Array<number>(classCount).fill(0);
    support.forEach((embedding, index) => {
        const label = supportLabels[index] ?? 0;
        const prototype = prototypes[label] ?? [0, 0];
        prototype[0] = (prototype[0] ?? 0) + (embedding[0] ?? 0);
        prototype[1] = (prototype[1] ?? 0) + (embedding[1] ?? 0);
        counts[label] = (counts[label] ?? 0) + 1;
    });
    prototypes.forEach((prototype, k) => {
        const count = counts[k] ?? 0;
        if (count > 0) {
            prototype[0] = (prototype[0] ?? 0) / count;
            prototype[1] = (prototype[1] ?? 0) / count;
        }
    });

    const distances: number[][] = [];
    const probabilities: number[][] = [];
    let loss = 0;
    query.forEach((embedding, qIndex) => {
        const row = prototypes.map((prototype) => squaredDistance(embedding, prototype));
        distances.push(row);
        const maxLogit = Math.max(...row.map((d) => -d));
        const exps = row.map((d) => Math.exp(-d - maxLogit));
        const total = exps.reduce((a, b) => a + b, 0);
        const probs = exps.map((value) => value / total);
        probabilities.push(probs);
        loss -= Math.log(Math.max(1e-15, probs[queryLabels[qIndex] ?? 0] ?? 0));
    });

    const gradQuery = query.map(() => [0, 0] as number[]);
    const gradPrototype = prototypes.map(() => [0, 0] as number[]);
    query.forEach((embedding, qIndex) => {
        const probs = probabilities[qIndex] ?? [];
        const truth = queryLabels[qIndex] ?? 0;
        for (let k = 0; k < classCount; k += 1) {
            const delta = (probs[k] ?? 0) - (k === truth ? 1 : 0);
            const prototype = prototypes[k] ?? [0, 0];
            for (let dim = 0; dim < 2; dim += 1) {
                gradQuery[qIndex]![dim]! +=
                    2 * delta * ((prototype[dim] ?? 0) - (embedding[dim] ?? 0));
                gradPrototype[k]![dim]! +=
                    2 * delta * ((embedding[dim] ?? 0) - (prototype[dim] ?? 0));
            }
        }
    });
    const gradSupport = support.map((_embedding, index) => {
        const label = supportLabels[index] ?? 0;
        const count = counts[label] ?? 1;
        return [(gradPrototype[label]?.[0] ?? 0) / count, (gradPrototype[label]?.[1] ?? 0) / count];
    });

    return { prototypes, distances, probabilities, loss, gradSupport, gradQuery };
}

/** Build the scatter of support, query, and (once known) prototype nodes. */
function makeNodes(
    support: number[][],
    supportLabels: number[],
    query: number[][],
    prototypes: number[][],
    predicted: number[],
    activeQuery: number,
): VisualEntity[] {
    const nodes: VisualEntity[] = [];
    support.forEach((embedding, index) => {
        nodes.push({
            id: `support-${index}`,
            type: "node" as const,
            label: `s${index}: c${supportLabels[index] ?? 0}`,
            value: `(${embedding[0]?.toFixed(2)}, ${embedding[1]?.toFixed(2)})`,
            state: "visited" as EntityState,
            x: embedding[0] ?? 0,
            y: embedding[1] ?? 0,
            width: 0,
            height: 0,
            metadata: { kind: "support", class: supportLabels[index] ?? 0, index },
        });
    });
    query.forEach((embedding, index) => {
        const state: EntityState =
            index === activeQuery
                ? "highlight"
                : predicted[index] === -1
                  ? "unvisited"
                  : "comparing";
        nodes.push({
            id: `query-${index}`,
            type: "node" as const,
            label: `q${index}: c${predicted[index] ?? -1}`,
            value: `(${embedding[0]?.toFixed(2)}, ${embedding[1]?.toFixed(2)})`,
            state,
            x: embedding[0] ?? 0,
            y: embedding[1] ?? 0,
            width: 0,
            height: 0,
            metadata: { kind: "query", predicted: predicted[index] ?? -1, index },
        });
    });
    prototypes.forEach((prototype, k) => {
        nodes.push({
            id: `prototype-${k}`,
            type: "node" as const,
            label: `p${k}`,
            value: `(${prototype[0]?.toFixed(2)}, ${prototype[1]?.toFixed(2)})`,
            state: "pivot" as EntityState,
            x: prototype[0] ?? 0,
            y: prototype[1] ?? 0,
            width: 0,
            height: 0,
            metadata: { kind: "prototype", class: k },
        });
    });
    return nodes;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ProtoInput | null) ?? {};
    const support =
        Array.isArray(task.support) && task.support.length >= 2
            ? task.support.map((point) => [point[0] ?? 0, point[1] ?? 0])
            : [
                  [0, 0],
                  [0.3, 0.1],
                  [0.1, -0.2],
                  [2, 2],
                  [2.3, 1.9],
                  [1.8, 2.2],
              ];
    const supportLabels =
        Array.isArray(task.supportLabels) && task.supportLabels.length === support.length
            ? task.supportLabels
            : [0, 0, 0, 1, 1, 1];
    const query =
        Array.isArray(task.query) && task.query.length >= 1
            ? task.query.map((point) => [point[0] ?? 0, point[1] ?? 0])
            : [
                  [0.2, 0.1],
                  [1.9, 2.1],
                  [1.2, 1.0],
                  [0.9, 1.2],
              ];
    const queryLabels =
        Array.isArray(task.queryLabels) && task.queryLabels.length === query.length
            ? task.queryLabels
            : [0, 1, 0, 1];
    const learningRate =
        typeof task.learningRate === "number" && task.learningRate > 0 ? task.learningRate : 0.05;
    const steps =
        typeof task.steps === "number" ? Math.max(1, Math.min(10, Math.floor(task.steps))) : 3;
    const classCount = Math.max(...supportLabels, ...queryLabels) + 1;

    let step = 0;
    let state = evaluate(support, supportLabels, query, queryLabels, classCount);
    let predicted = state.probabilities.map((row) => row.indexOf(Math.max(...row)));
    yield {
        stepNumber: step,
        entities: makeNodes(
            support,
            supportLabels,
            query,
            [],
            predicted.map(() => -1),
            -1,
        ),
        edges: [],
        description: `Episodic task with ${support.length} support and ${query.length} query embeddings over ${classCount} classes.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { classCount, learningRate, steps },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeNodes(
            support,
            supportLabels,
            query,
            state.prototypes,
            predicted.map(() => -1),
            -1,
        ),
        edges: [],
        description: `Prototypes are the class means: p0 (${state.prototypes[0]?.map((v) => v.toFixed(2)).join(", ")}) and p1 (${state.prototypes[1]?.map((v) => v.toFixed(2)).join(", ")}).`,
        codeLineNumber: 1,
        layout: "point",
        meta: { prototypes: state.prototypes.map((row) => row.slice()), classCount },
    };
    step += 1;

    for (let iteration = 0; iteration < steps; iteration += 1) {
        const distances = state.distances;
        const probabilities = state.probabilities;
        const predictedNow = probabilities.map((row) => row.indexOf(Math.max(...row)));
        predicted = predictedNow;

        yield {
            stepNumber: step,
            entities: makeNodes(support, supportLabels, query, state.prototypes, predictedNow, 0),
            edges: [],
            description: `Squared distances from query 0 to the prototypes: ${(distances[0] ?? []).map((d) => d.toFixed(3)).join(", ")}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { step: iteration + 1, distances: distances.map((row) => row.slice()) },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeNodes(support, supportLabels, query, state.prototypes, predictedNow, 1),
            edges: [],
            description: `Softmax probabilities for query 1: ${(probabilities[1] ?? []).map((p) => p.toFixed(4)).join(", ")}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { step: iteration + 1, probabilities: probabilities.map((row) => row.slice()) },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeNodes(support, supportLabels, query, state.prototypes, predictedNow, -1),
            edges: [],
            description: `Episodic negative log likelihood ${state.loss.toFixed(6)} across ${query.length} queries.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { step: iteration + 1, loss: state.loss },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeNodes(support, supportLabels, query, state.prototypes, predictedNow, 2),
            edges: [],
            description: `Backpropagated gradients: largest query gradient ${Math.max(...state.gradQuery.map((g) => Math.hypot(g[0] ?? 0, g[1] ?? 0))).toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "point",
            meta: {
                step: iteration + 1,
                gradSupport: state.gradSupport.map((row) => row.slice()),
                gradQuery: state.gradQuery.map((row) => row.slice()),
            },
        };
        step += 1;

        for (let index = 0; index < support.length; index += 1) {
            support[index] = [
                (support[index]?.[0] ?? 0) - learningRate * (state.gradSupport[index]?.[0] ?? 0),
                (support[index]?.[1] ?? 0) - learningRate * (state.gradSupport[index]?.[1] ?? 0),
            ];
        }
        for (let index = 0; index < query.length; index += 1) {
            query[index] = [
                (query[index]?.[0] ?? 0) - learningRate * (state.gradQuery[index]?.[0] ?? 0),
                (query[index]?.[1] ?? 0) - learningRate * (state.gradQuery[index]?.[1] ?? 0),
            ];
        }
        state = evaluate(support, supportLabels, query, queryLabels, classCount);
        predicted = state.probabilities.map((row) => row.indexOf(Math.max(...row)));
        yield {
            stepNumber: step,
            entities: makeNodes(support, supportLabels, query, state.prototypes, predicted, -1),
            edges: [],
            description: `Gradient step ${iteration + 1}: embeddings moved by ${learningRate}; loss now ${state.loss.toFixed(6)}.`,
            codeLineNumber: 6,
            layout: "point",
            meta: {
                step: iteration + 1,
                loss: state.loss,
                prototypes: state.prototypes.map((row) => row.slice()),
                support: support.map((row) => row.slice()),
                query: query.map((row) => row.slice()),
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeNodes(support, supportLabels, query, state.prototypes, predicted, -1),
        edges: [],
        description: `Done: final loss ${state.loss.toFixed(6)}; predicted query classes ${predicted.join(", ")}.`,
        codeLineNumber: 7,
        layout: "point",
        meta: {
            loss: state.loss,
            predicted,
            truth: queryLabels.slice(),
            accuracy:
                predicted.filter((label, index) => label === queryLabels[index]).length /
                query.length,
            prototypes: state.prototypes.map((row) => row.slice()),
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "In few-shot learning you see only a handful of examples per class, so memorizing a classifier is hopeless. Prototypical networks instead represent each class by the average of its examples in an embedding space. A new point is then classified by whichever average is closest. Training simply pulls queries toward their own class average and pushes them away from the others, which also tightens each class cloud.",
        invariants: [
            "Each prototype is the arithmetic mean of the support embeddings of its class.",
            "The class probabilities are a softmax over negative squared distances and sum to one.",
            "The loss is nonnegative because it is a negative log of a probability at most one.",
        ],
        correctness:
            "For a fixed query the logit of class k is minus the squared distance to prototype k, so the softmax assigns the most mass to the nearest prototype. The gradient of the loss with respect to a logit is the probability minus the indicator of the true class, and the chain rule through the squared distance gives two times that difference times the displacement between query and prototype. Support gradients receive the prototype gradient divided by the class count because averaging distributes evenly. Following the negative gradient therefore decreases the loss, which the finite-difference check confirms numerically.",
        complexityRationale:
            "Each pass computes K distances per query and touches every support embedding once, so a step is linear in the number of examples times the number of classes. The embeddings and prototypes are the only state kept.",
        uses: [
            "Few-shot image classification with small labeled support sets",
            "Metric learning for retrieval and matching",
            "Rapid adaptation in low-data regimes such as medical imaging",
        ],
        references: [
            "Snell, Swersky, and Zemel, Prototypical Networks for Few-Shot Learning, NeurIPS 2017",
            "Koch, Zemel, and Salakhutdinov, Siamese Neural Networks for One-Shot Image Recognition, 2015",
        ],
        workedExample:
            "Two classes sit near the origin and near (2, 2). A query at (0.9, 1.2) is nearly equidistant from both prototypes, so the softmax gives it roughly even probabilities, and the loss is close to log 2. If its true class is the origin class, the gradient pulls it toward the origin prototype and pushes the far prototype away, and after a few steps its probability for the true class rises.",
    },
    id: "prototypical-networks",
    name: "Prototypical Networks",
    category: "ml-ai",
    complexity: { time: "O(steps * (S + Q) * K)", space: "O((S + Q) * d)" },
    defaultInput: {
        support: [
            [0, 0],
            [0.3, 0.1],
            [0.1, -0.2],
            [2, 2],
            [2.3, 1.9],
            [1.8, 2.2],
        ],
        supportLabels: [0, 0, 0, 1, 1, 1],
        query: [
            [0.2, 0.1],
            [1.9, 2.1],
            [1.2, 1.0],
            [0.9, 1.2],
        ],
        queryLabels: [0, 1, 0, 1],
        learningRate: 0.05,
        steps: 3,
    },
    visualType: "point",
    run,
    pseudocode: [
        "embed the support and query samples",
        "compute each class prototype as the mean of its support embeddings",
        "measure the squared distance from every query to every prototype",
        "turn negative distances into class probabilities with a softmax",
        "accumulate the negative log likelihood of the true classes",
        "backpropagate the loss to the support and query embeddings",
        "take a gradient step and recompute the prototypes",
        "done: report the loss and the predicted query classes",
    ],
};

export default module;
