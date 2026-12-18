/**
 * active-learning-uncertainty.ts - Uncertainty Sampling for Active Learning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Active learning asks which unlabeled example is most useful to label next.
 * Uncertainty sampling trains a classifier, measures the predictive entropy of
 * every unlabeled point, and queries the point the model is least sure about.
 * This module uses a k-nearest-neighbor classifier with Laplace smoothing, so
 * the probabilities and entropies are exact and easy to replay.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds * n * |labeled| log |labeled|)
 *   Space: O(n) for the per-point probabilities and entropies
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every pool point is a node at its coordinates.
 *   - Labeled points are filled, unlabeled points are hollow, and the queried
 *     point is the pivot.
 *   - Edges from the queried point go to its nearest labeled neighbors.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Point = [number, number];

interface ActiveInput {
    points?: Point[];
    labels?: number[];
    initial?: number[];
    rounds?: number;
}

function toPoint(value: unknown, fallback: Point): Point {
    if (!Array.isArray(value) || value.length < 2) {
        return fallback;
    }
    const x = Number(value[0]);
    const y = Number(value[1]);
    return [Number.isFinite(x) ? x : fallback[0], Number.isFinite(y) ? y : fallback[1]];
}

interface Prediction {
    p0: number;
    p1: number;
    entropy: number;
    neighbors: number[];
}

function predict(
    point: Point,
    index: number,
    points: Point[],
    labels: number[],
    labeled: number[],
): Prediction {
    const k = Math.min(3, labeled.length);
    const ranked = labeled
        .map((other) => ({
            other,
            distance:
                (point[0] - (points[other]?.[0] ?? 0)) ** 2 +
                (point[1] - (points[other]?.[1] ?? 0)) ** 2,
        }))
        .sort((a, b) => (a.distance !== b.distance ? a.distance - b.distance : a.other - b.other))
        .slice(0, k);
    let zeros = 0;
    let ones = 0;
    for (const entry of ranked) {
        if ((labels[entry.other] ?? 0) === 0) {
            zeros += 1;
        } else {
            ones += 1;
        }
    }
    const p0 = (zeros + 1) / (k + 2);
    const p1 = (ones + 1) / (k + 2);
    const entropy = -(p0 * Math.log2(p0) + p1 * Math.log2(p1));
    return { p0, p1, entropy, neighbors: ranked.map((entry) => entry.other) };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ActiveInput | null) ?? {};
    const rawPoints = Array.isArray(task.points)
        ? task.points
        : [
              [-2.0, -1.5],
              [-1.5, -2.0],
              [-1.0, -0.8],
              [-0.6, -1.6],
              [-0.2, -0.5],
              [0.2, 0.6],
              [0.6, 1.4],
              [1.1, 0.9],
              [1.6, 2.1],
              [2.0, 1.4],
              [1.2, 2.3],
              [-1.8, 0.4],
          ];
    const points: Point[] = rawPoints.map((value) => toPoint(value, [0, 0]));
    const rawLabels = Array.isArray(task.labels)
        ? task.labels
        : [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0];
    const labels = points.map((_point, index) => (Number(rawLabels[index]) === 1 ? 1 : 0));
    const n = points.length;
    const requestedRounds = Number(task.rounds);
    const rounds = Math.max(
        0,
        Math.min(n, Number.isFinite(requestedRounds) ? Math.floor(requestedRounds) : 8),
    );

    const initial =
        Array.isArray(task.initial) && task.initial.length > 0
            ? task.initial.map((v) => Math.floor(Number(v))).filter((v) => v >= 0 && v < n)
            : [0];
    const labeled: number[] = [];
    for (const index of initial) {
        if (!labeled.includes(index)) {
            labeled.push(index);
        }
    }
    if (labeled.length === 0 && n > 0) {
        labeled.push(0);
    }

    let selected = -1;
    let predictions: Prediction[] = points.map((point, index) =>
        predict(point, index, points, labels, labeled),
    );

    const makeEntities = (phase: string): VisualEntity[] =>
        points.map((point, index) => {
            const isLabeled = labeled.includes(index);
            let state: EntityState = "unvisited";
            if (isLabeled) {
                state = "sorted";
            }
            if (index === selected) {
                state = "pivot";
            } else if (
                phase === "entropy" &&
                !isLabeled &&
                predictions[index]?.entropy ===
                    Math.max(
                        ...points.map((_p, i) =>
                            labeled.includes(i) ? -1 : (predictions[i]?.entropy ?? -1),
                        ),
                    )
            ) {
                state = "comparing";
            }
            return {
                id: `pool-${index}`,
                type: "node",
                label: isLabeled ? `${index}:${labels[index]}` : `${index}:?`,
                value: [point[0], point[1]],
                state,
                x: point[0],
                y: point[1],
                width: 0,
                height: 0,
                metadata: {
                    index,
                    label: isLabeled ? (labels[index] ?? 0) : -1,
                    labeled: isLabeled,
                    p0: predictions[index]?.p0 ?? 0.5,
                    p1: predictions[index]?.p1 ?? 0.5,
                    entropy: predictions[index]?.entropy ?? 1,
                    selected: index === selected,
                },
            };
        });

    const makeEdges = (): VisualEdge[] => {
        if (selected < 0) {
            return [];
        }
        const point = points[selected] ?? [0, 0];
        return (predictions[selected]?.neighbors ?? []).map((neighbor) => ({
            id: `al-edge-${selected}-${neighbor}`,
            sourceId: `pool-${selected}`,
            targetId: `pool-${neighbor}`,
            label: Math.sqrt(
                (point[0] - (points[neighbor]?.[0] ?? 0)) ** 2 +
                    (point[1] - (points[neighbor]?.[1] ?? 0)) ** 2,
            ).toFixed(2),
            state: "comparing",
            directed: false,
        }));
    };

    let step = 0;
    const emit = (line: number, description: string, phase: string): VisualFrame => {
        const k = Math.min(3, labeled.length);
        const correct = points.filter(
            (_point, index) =>
                ((predictions[index]?.p0 ?? 0.5) >= (predictions[index]?.p1 ?? 0.5) ? 0 : 1) ===
                labels[index],
        ).length;
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(phase),
            edges: phase === "select" ? makeEdges() : [],
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                round: phase === "setup" ? 0 : labeled.length,
                points: n,
                k,
                labeled: [...labeled],
                p0: predictions.map((p) => p.p0),
                p1: predictions.map((p) => p.p1),
                entropies: predictions.map((p) => p.entropy),
                selected,
                accuracy: n > 0 ? correct / n : 0,
                phase,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        0,
        `Active learning on ${n} pool points starting from ${labeled.length} labeled example(s).`,
        "setup",
    );

    for (let round = 0; round < rounds; round += 1) {
        yield emit(
            1,
            `Round ${round + 1}: ${labeled.length} labels available, ${n - labeled.length} still unknown.`,
            "round",
        );
        predictions = points.map((point, index) => predict(point, index, points, labels, labeled));
        yield emit(
            1,
            `Trained the ${Math.min(3, labeled.length)}-nearest-neighbor classifier on the labeled set.`,
            "train",
        );
        yield emit(
            2,
            `Computed the class probabilities of every pool point from its nearest labeled neighbors.`,
            "probability",
        );
        yield emit(
            2,
            `Scored the unlabeled points by predictive entropy; the largest is ${Math.max(...points.map((_p, i) => (labeled.includes(i) ? -1 : (predictions[i]?.entropy ?? -1)))).toFixed(4)} bits.`,
            "entropy",
        );

        selected = -1;
        let bestEntropy = -1;
        for (let index = 0; index < n; index += 1) {
            if (labeled.includes(index)) {
                continue;
            }
            const entropy = predictions[index]?.entropy ?? 0;
            if (entropy > bestEntropy + 1e-12) {
                bestEntropy = entropy;
                selected = index;
            }
        }
        if (selected < 0) {
            yield emit(3, "No unlabeled point remains, so the query stops.", "select");
            break;
        }
        yield emit(
            3,
            `Query point ${selected} with entropy ${bestEntropy.toFixed(4)} bits (ties go to the smaller index).`,
            "select",
        );

        labeled.push(selected);
        labeled.sort((a, b) => a - b);
        predictions = points.map((point, index) => predict(point, index, points, labels, labeled));
        yield emit(
            3,
            `Revealed label ${labels[selected]} for point ${selected} and added it to the training set.`,
            "reveal",
        );
        selected = -1;
    }

    yield emit(
        4,
        `Done: labeled ${labeled.length} points with pool accuracy ${((points.filter((_point, index) => ((predictions[index]?.p0 ?? 0.5) >= (predictions[index]?.p1 ?? 0.5) ? 0 : 1) === labels[index]).length / Math.max(1, n)) * 100).toFixed(1)}%.`,
        "final",
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Labeling data is expensive, so pick the example that teaches the most. A model that is unsure about a point has nearly equal class probabilities there, and its entropy is highest. Querying that point resolves the most ambiguity, then retrain and repeat.",
        invariants: [
            "The labeled set only grows and never contains duplicates.",
            "Class probabilities come from the nearest labeled neighbors with Laplace smoothing and sum to one.",
            "Entropy is maximal at a fifty-fifty split and zero at a certain prediction.",
            "The queried point is unlabeled and has the largest entropy, with ties broken by index.",
        ],
        correctness:
            "For each unlabeled point the classifier's predictive distribution is computed exactly from its k nearest labeled neighbors, so the entropy is the exact uncertainty of that model. Choosing the argmax entropy is the defining rule of uncertainty sampling. Since one new label is added per round and the pool is finite, the loop terminates after at most the pool size.",
        complexityRationale:
            "Each round scores n points and each score sorts |labeled| distances, so a round costs O(n * |labeled| log |labeled|). Over R rounds the total is O(R * n * L log L), and storing the probabilities for every point costs O(n) space.",
        uses: [
            "Reducing annotation cost for text and image classifiers",
            "Adaptive experiment design where each label is expensive",
            "Bootstrapping a dataset when only a handful of examples are labeled",
        ],
        references: [
            "Settles, Active Learning Literature Survey, University of Wisconsin-Madison, 2009",
            "Lewis and Gale, A Sequential Algorithm for Training Text Classifiers, SIGIR 1994",
        ],
        workedExample:
            "One point from each cluster is labeled. A point sitting exactly between the clusters has neighbors of both classes, so its probabilities are near one half and its entropy is near one bit. Points deep inside a cluster have entropy near zero. The algorithm queries the boundary point first, and its label sharpens the decision region for the next round.",
    },
    id: "active-learning-uncertainty",
    name: "Active Learning (Uncertainty Sampling)",
    category: "ml-ai",
    complexity: { time: "O(rounds * n * L log L)", space: "O(n)" },
    defaultInput: {
        points: [
            [-2.0, -1.5],
            [-1.5, -2.0],
            [-1.0, -0.8],
            [-0.6, -1.6],
            [-0.2, -0.5],
            [0.2, 0.6],
            [0.6, 1.4],
            [1.1, 0.9],
            [1.6, 2.1],
            [2.0, 1.4],
            [1.2, 2.3],
            [-1.8, 0.4],
        ],
        labels: [0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 0],
        initial: [0],
        rounds: 8,
    },
    visualType: "point",
    run,
    pseudocode: [
        "start with the initially labeled points",
        "for each round until the budget is exhausted: train the nearest-neighbor classifier on the labeled set",
        "compute every point's class probabilities and score unlabeled points by entropy",
        "select the highest-entropy point (ties by index) and reveal its label",
        "done: report the labeled set and the pool accuracy",
    ],
};

export default module;
