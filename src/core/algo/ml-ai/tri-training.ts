/**
 * tri-training.ts - Semi-Supervised Learning with Three Classifiers
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Tri-training labels unlabeled data without ever asking a human. Three
 * classifiers start from bootstrap samples of the labeled set. For each
 * unlabeled example, if two classifiers agree, the example joins the training
 * set of the third one. Repeating the round lets the three models teach each
 * other, while the requirement that two must agree filters out confident
 * mistakes by any single model.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds * unlabeled * models * trainingSetSize)
 *   Space: O(labeled + unlabeled) plus the three training sets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Labeled points are sorted, unlabeled points unvisited.
 *   - The example under review is active; points that gained a pseudo-label
 *     this round are visited.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface TriInput {
    points?: Point[];
    labels?: number[];
    unlabeled?: number[];
    rounds?: number;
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

function squaredDistance(a: Point, b: Point): number {
    return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2;
}

/** One-nearest-neighbor prediction over an ordered training set. */
function predict(
    set: number[],
    labels: Map<number, number>,
    points: Point[],
    index: number,
): number {
    let best = -1;
    let bestDistance = Infinity;
    for (const member of set) {
        const from = points[member];
        const to = points[index];
        if (!from || !to) {
            continue;
        }
        const distance = squaredDistance(from, to);
        if (distance < bestDistance) {
            bestDistance = distance;
            best = member;
        }
    }
    return best < 0 ? 0 : (labels.get(best) ?? 0);
}

function makeEntities(
    points: Point[],
    labeled: Set<number>,
    pseudo: Set<number>,
    current: number | null,
): VisualEntity[] {
    return points.map(([x, y], index) => {
        let state: EntityState = "unvisited";
        if (labeled.has(index)) {
            state = "sorted";
        } else if (pseudo.has(index)) {
            state = "visited";
        }
        if (current === index) {
            state = "active";
        }
        return {
            id: `point-${index}`,
            type: "node",
            label: `${index}`,
            value: [x, y],
            state,
            x: 120 + x * 45,
            y: 120 + y * 45,
            width: 0,
            height: 0,
            metadata: { index, labeled: labeled.has(index), pseudo: pseudo.has(index) },
        };
    });
}

/** The tri-training generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TriInput | null) ?? {};
    const points: Point[] = task.points ?? [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
        [0.2, 0.1],
        [0.8, 0.9],
        [0.1, 0.9],
        [0.9, 0.2],
        [2, 2],
        [-1, 0.5],
    ];
    const labels: number[] = task.labels ?? [0, 0, 1, 1, -1, -1, -1, -1, -1, -1];
    const unlabeled: number[] = task.unlabeled ?? [4, 5, 6, 7, 8, 9];
    const rounds = Math.min(
        50,
        Math.max(1, typeof task.rounds === "number" ? Math.floor(task.rounds) : 3),
    );
    const seed = typeof task.seed === "number" ? Math.floor(task.seed) : 5;
    const random = mulberry32(seed);

    const labeledIndices = points
        .map((_point, index) => index)
        .filter((index) => (labels[index] ?? -1) >= 0);
    const modelSets: number[][] = [];
    const modelLabels: Array<Map<number, number>> = [];
    for (let model = 0; model < 3; model += 1) {
        const set: number[] = [];
        const map = new Map<number, number>();
        for (let draw = 0; draw < labeledIndices.length; draw += 1) {
            const picked =
                labeledIndices[
                    Math.floor(random() * labeledIndices.length) % labeledIndices.length
                ]!;
            set.push(picked);
            map.set(picked, labels[picked] ?? 0);
        }
        modelSets.push(set);
        modelLabels.push(map);
    }
    const labeled = new Set(labeledIndices);
    const pseudo = new Set<number>();
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeEntities(points, labeled, pseudo, null),
        edges: [],
        description: `Three models start from bootstrap samples of ${labeledIndices.length} labeled points.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { sets: modelSets.map((set) => [...set]), seed, rounds },
    };
    step += 1;

    for (let round = 0; round < rounds; round += 1) {
        yield {
            stepNumber: step,
            entities: makeEntities(points, labeled, pseudo, null),
            edges: [],
            description: `Round ${round + 1} of ${rounds}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: { sets: modelSets.map((set) => [...set]), round },
        };
        step += 1;

        for (const index of unlabeled) {
            yield {
                stepNumber: step,
                entities: makeEntities(points, labeled, pseudo, index),
                edges: [],
                description: `Review unlabeled point ${index}.`,
                codeLineNumber: 2,
                layout: "point",
                meta: { sets: modelSets.map((set) => [...set]), point: index },
            };
            step += 1;

            const predictions = modelSets.map((set, model) =>
                predict(set, modelLabels[model]!, points, index),
            );
            yield {
                stepNumber: step,
                entities: makeEntities(points, labeled, pseudo, index),
                edges: [],
                description: `Model predictions for point ${index}: [${predictions.join(", ")}].`,
                codeLineNumber: 3,
                layout: "point",
                meta: { sets: modelSets.map((set) => [...set]), point: index, predictions },
            };
            step += 1;

            let agreed = -1;
            for (let model = 0; model < 3; model += 1) {
                const others = [0, 1, 2].filter((candidate) => candidate !== model);
                if (predictions[others[0]!] === predictions[others[1]!]) {
                    agreed = predictions[others[0]!]!;
                    break;
                }
            }
            if (agreed < 0) {
                continue;
            }
            yield {
                stepNumber: step,
                entities: makeEntities(points, labeled, pseudo, index),
                edges: [],
                description: `At least two models agree that point ${index} has label ${agreed}.`,
                codeLineNumber: 4,
                layout: "point",
                meta: { sets: modelSets.map((set) => [...set]), point: index, agreed },
            };
            step += 1;

            for (let model = 0; model < 3; model += 1) {
                const others = [0, 1, 2].filter((candidate) => candidate !== model);
                if (predictions[others[0]!] !== predictions[others[1]!]) {
                    continue;
                }
                if (modelSets[model]!.includes(index) || modelLabels[model]!.has(index)) {
                    continue;
                }
                modelSets[model]!.push(index);
                modelLabels[model]!.set(index, agreed);
                pseudo.add(index);
                yield {
                    stepNumber: step,
                    entities: makeEntities(points, labeled, pseudo, index),
                    edges: [],
                    description: `Add point ${index} with label ${agreed} to model ${model}.`,
                    codeLineNumber: 5,
                    layout: "point",
                    meta: {
                        sets: modelSets.map((set) => [...set]),
                        point: index,
                        model,
                        label: agreed,
                    },
                };
                step += 1;
            }
        }

        yield {
            stepNumber: step,
            entities: makeEntities(points, labeled, pseudo, null),
            edges: [],
            description: `Retrain: training set sizes are [${modelSets.map((set) => set.length).join(", ")}].`,
            codeLineNumber: 6,
            layout: "point",
            meta: { sets: modelSets.map((set) => [...set]), round },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeEntities(points, labeled, pseudo, null),
        edges: [],
        description: `Done: ${pseudo.size} point(s) received a pseudo-label; set sizes [${modelSets.map((set) => set.length).join(", ")}].`,
        codeLineNumber: 7,
        layout: "point",
        meta: {
            sets: modelSets.map((set) => [...set]),
            pseudo: [...pseudo].sort((a, b) => a - b),
        },
    };
}

/** The tri-training module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A single model's confident guess is not trustworthy, but two models that were trained differently agreeing is much stronger evidence. Tri-training exploits this: each model labels examples only when the other two agree, and then learns from them. The models slowly become more accurate without any new human labels.",
        invariants: [
            "Each model keeps its own training set.",
            "A point is added to a model only when the other two models agree on its label.",
            "A model never loses an example once it has been added.",
        ],
        correctness:
            "Under the assumption that the base learners make independent errors, the probability that two of three agree on a wrong label is lower than the probability that one is wrong, so the added labels are more reliable than any single model's guess. Each round only grows the training sets, and the number of unlabeled points is finite, so the procedure terminates after the fixed number of rounds.",
        complexityRationale:
            "Every unlabeled example asks each of the three models for a nearest-neighbor prediction, which scans that model's training set, so a round costs O(unlabeled * models * trainingSetSize). The point coordinates and the three sets are the only storage, giving O(labeled + unlabeled) space per model.",
        uses: [
            "Text classification when only a few documents are labeled",
            "Named entity recognition with limited annotation",
            "Any setting where unlabeled data is cheap and labels are expensive",
        ],
        references: [
            "Zhou and Li, Tri-Training: Exploiting Unlabeled Data Using Three Classifiers, IEEE TKDE 2005",
            "Blum and Mitchell, Combining Labeled and Unlabeled Data with Co-Training, COLT 1998",
        ],
        workedExample:
            "Four labeled points form two classes. A bootstrap sample for model 0 happens to omit the only point of class 1, so it predicts class 0 everywhere. Models 1 and 2 still hold a class-1 point and agree on an unlabeled example near (1, 1), so that example joins model 0's set and repairs its blind spot.",
    },
    id: "tri-training",
    name: "Tri-Training",
    category: "ml-ai",
    complexity: {
        time: "O(rounds * unlabeled * models * trainingSetSize)",
        space: "O(labeled + unlabeled)",
    },
    defaultInput: {
        points: [
            [0, 0],
            [1, 0],
            [0, 1],
            [1, 1],
            [0.2, 0.1],
            [0.8, 0.9],
            [0.1, 0.9],
            [0.9, 0.2],
            [2, 2],
            [-1, 0.5],
        ],
        labels: [0, 0, 1, 1, -1, -1, -1, -1, -1, -1],
        unlabeled: [4, 5, 6, 7, 8, 9],
        rounds: 3,
        seed: 5,
    },
    visualType: "point",
    run,
    pseudocode: [
        "train three models on bootstrap samples of the labeled set",
        "repeat for a fixed number of rounds",
        "for each unlabeled example",
        "collect the predictions of all three models",
        "if two models agree on the label",
        "add the example to the third model's training set",
        "retrain each model on its augmented set",
        "done: report the three models and their pseudo-labels",
    ],
};

export default module;
