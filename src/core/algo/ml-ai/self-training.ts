/**
 * self-training.ts - Semi-Supervised Nearest-Centroid Self-Training
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Self-training turns a handful of labels into many. A simple nearest-centroid
 * classifier is fit to the labeled points, every unlabeled point is scored by
 * how much closer it is to one center than the other, and the most confident
 * points receive pseudo-labels. Those points join the labeled set, the centers
 * are re-estimated, and the loop repeats until nothing confident remains. The
 * dangerous part is the feedback: a wrong pseudo-label can pull a center toward
 * the wrong cluster, which is why the confidence threshold and the per-round cap
 * matter.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds * n * d) for n points in d dimensions
 *   Space: O(n * d) for the points and O(n) for the labels
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Class centers are summarized in meta; each point's color shows whether it
 *     is truly labeled, newly pseudo-labeled, previously pseudo-labeled, or
 *     still unlabeled.
 *   - The selected points of a round are highlighted before they are absorbed.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SelfTrainingInput {
    points?: number[][];
    labels?: number[];
    threshold?: number;
    perRound?: number;
    maxRounds?: number;
}

interface labeledPoint {
    x: number;
    y: number;
}

function distance(a: labeledPoint, b: labeledPoint): number {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Mean position of the points whose current label equals the class. */
export function centerOf(points: labeledPoint[], labels: number[], cls: number): labeledPoint {
    let x = 0;
    let y = 0;
    let count = 0;
    points.forEach((point, index) => {
        if (labels[index] === cls) {
            x += point.x;
            y += point.y;
            count += 1;
        }
    });
    return count > 0 ? { x: x / count, y: y / count } : { x: 0, y: 0 };
}

function makeNodes(
    points: labeledPoint[],
    labels: number[],
    original: number[],
    selected: Set<number>,
    round: number,
    final: boolean,
): VisualEntity[] {
    return points.map((point, index) => {
        const label = labels[index] ?? 0;
        let state: EntityState;
        if (final) {
            state = "sorted";
        } else if (selected.has(index)) {
            state = "comparing";
        } else if (original[index] !== 0) {
            state = label > 0 ? "active" : "highlight";
        } else if (label !== 0) {
            state = "visited";
        } else {
            state = "unvisited";
        }
        return {
            id: `point-${index}`,
            type: "node" as const,
            label: label === 0 ? "?" : label > 0 ? "+" : "-",
            value: `(${point.x.toFixed(2)}, ${point.y.toFixed(2)})`,
            state,
            x: point.x,
            y: point.y,
            width: 0,
            height: 0,
            metadata: {
                index,
                label,
                original: original[index] ?? 0,
                pseudo: (original[index] ?? 0) === 0 && label !== 0,
                round,
            },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SelfTrainingInput | null) ?? {};
    const rawPoints =
        Array.isArray(task.points) && task.points.length >= 4
            ? task.points
            : [
                  [2.1, 2.0],
                  [1.8, 2.4],
                  [2.5, 1.7],
                  [1.6, 1.9],
                  [2.3, 2.6],
                  [0.3, -0.2],
                  [-2.2, -1.8],
                  [-1.7, -2.3],
                  [-2.4, -1.6],
                  [-1.8, -2.6],
                  [-2.1, -2.1],
                  [-0.4, 0.4],
              ];
    const points: labeledPoint[] = rawPoints.map((pair) => ({ x: pair[0] ?? 0, y: pair[1] ?? 0 }));
    const rawLabels =
        Array.isArray(task.labels) && task.labels.length === points.length
            ? task.labels
            : [1, 0, 0, 0, 0, 0, -1, 0, 0, 0, 0, 0];
    const original = rawLabels.map((value) => (value > 0 ? 1 : value < 0 ? -1 : 0));
    const labels: number[] = original.slice();
    const threshold =
        typeof task.threshold === "number" && task.threshold >= 0 ? task.threshold : 0.2;
    const perRound = typeof task.perRound === "number" ? Math.max(1, Math.floor(task.perRound)) : 3;
    const maxRounds =
        typeof task.maxRounds === "number"
            ? Math.min(100, Math.max(1, Math.floor(task.maxRounds)))
            : 5;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeNodes(points, labels, original, new Set<number>(), 0, false),
        edges: [],
        description: `${points.length} points with ${original.filter((value) => value !== 0).length} labels and the rest unlabeled.`,
        codeLineNumber: 0,
        layout: "point",
        meta: {
            round: 0,
            labeled: original.filter((value) => value !== 0).length,
            threshold,
            perRound,
        },
    };
    step += 1;

    let positive = centerOf(points, labels, 1);
    let negative = centerOf(points, labels, -1);
    yield {
        stepNumber: step,
        entities: makeNodes(points, labels, original, new Set<number>(), 0, false),
        edges: [],
        description: `Initial centers: positive (${positive.x.toFixed(2)}, ${positive.y.toFixed(2)}), negative (${negative.x.toFixed(2)}, ${negative.y.toFixed(2)}).`,
        codeLineNumber: 1,
        layout: "point",
        meta: { round: 0, positive: [positive.x, positive.y], negative: [negative.x, negative.y] },
    };
    step += 1;

    for (let round = 1; round <= maxRounds; round += 1) {
        const scored = points
            .map((point, index) => {
                if ((labels[index] ?? 0) !== 0) {
                    return null;
                }
                const dPositive = distance(point, positive);
                const dNegative = distance(point, negative);
                return {
                    index,
                    confidence: Math.abs(dPositive - dNegative),
                    assigned: dPositive < dNegative ? 1 : -1,
                };
            })
            .filter(
                (entry): entry is { index: number; confidence: number; assigned: number } =>
                    entry !== null,
            )
            .sort((a, b) => b.confidence - a.confidence || a.index - b.index);

        yield {
            stepNumber: step,
            entities: makeNodes(points, labels, original, new Set<number>(), round, false),
            edges: [],
            description: `Round ${round}: score ${scored.length} unlabeled points by the distance gap to the two centers.`,
            codeLineNumber: 2,
            layout: "point",
            meta: {
                round,
                scores: scored.map((entry) => [entry.index, entry.confidence, entry.assigned]),
                positive: [positive.x, positive.y],
                negative: [negative.x, negative.y],
            },
        };
        step += 1;

        const chosen = scored.filter((entry) => entry.confidence >= threshold).slice(0, perRound);
        const selected = new Set(chosen.map((entry) => entry.index));
        yield {
            stepNumber: step,
            entities: makeNodes(points, labels, original, selected, round, false),
            edges: [],
            description: `${chosen.length} points clear the confidence threshold ${threshold}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { round, selected: [...selected], threshold },
        };
        step += 1;

        if (chosen.length === 0) {
            yield {
                stepNumber: step,
                entities: makeNodes(points, labels, original, new Set<number>(), round, false),
                edges: [],
                description: "No unlabeled point is confident enough, so the loop stops.",
                codeLineNumber: 6,
                layout: "point",
                meta: { round, selected: [], stopped: true },
            };
            step += 1;
            break;
        }

        for (const entry of chosen) {
            labels[entry.index] = entry.assigned;
        }
        yield {
            stepNumber: step,
            entities: makeNodes(points, labels, original, selected, round, false),
            edges: [],
            description: `Add ${chosen.length} pseudo-labeled points to the labeled set.`,
            codeLineNumber: 4,
            layout: "point",
            meta: {
                round,
                labeled: labels.filter((value) => value !== 0).length,
                added: chosen.length,
            },
        };
        step += 1;

        positive = centerOf(points, labels, 1);
        negative = centerOf(points, labels, -1);
        yield {
            stepNumber: step,
            entities: makeNodes(points, labels, original, new Set<number>(), round, false),
            edges: [],
            description: `Re-estimate centers: positive (${positive.x.toFixed(2)}, ${positive.y.toFixed(2)}), negative (${negative.x.toFixed(2)}, ${negative.y.toFixed(2)}).`,
            codeLineNumber: 5,
            layout: "point",
            meta: { round, positive: [positive.x, positive.y], negative: [negative.x, negative.y] },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeNodes(points, labels, original, new Set<number>(), round, false),
            edges: [],
            description: `Round ${round} complete: repeat while confident unlabeled points remain.`,
            codeLineNumber: 6,
            layout: "point",
            meta: { round, labeled: labels.filter((value) => value !== 0).length },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeNodes(points, labels, original, new Set<number>(), maxRounds, true),
        edges: [],
        description: `Done: ${labels.filter((value) => value !== 0).length} labeled points, final centers (${positive.x.toFixed(2)}, ${positive.y.toFixed(2)}) and (${negative.x.toFixed(2)}, ${negative.y.toFixed(2)}).`,
        codeLineNumber: 7,
        layout: "point",
        meta: {
            labeled: labels.filter((value) => value !== 0).length,
            labels: labels.slice(),
            positive: [positive.x, positive.y],
            negative: [negative.x, negative.y],
            converged: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A few labels already tell you roughly where each class lives. Self-training uses that rough picture to label the easy cases, then uses the enlarged set to sharpen the picture. Points near the decision boundary are left alone because a wrong guess there would poison the next round. The method is only as good as its confidence measure and its willingness to stop early.",
        invariants: [
            "True labels are never changed; only unlabeled points receive pseudo-labels.",
            "A point is pseudo-labeled only when its confidence clears the threshold.",
            "The number of labeled points is nondecreasing across rounds.",
        ],
        correctness:
            "Each round assigns to an unlabeled point the class of the nearer centroid, which is exactly the decision rule of the nearest-centroid classifier. Because selected points satisfy the threshold and the selection is capped, the procedure is deterministic given the input. If the initial labels are consistent with the clusters, the centroids move toward the true cluster means, so the assigned labels agree with the nearest-centroid rule on the final labeled set. The loop terminates because every nonempty round strictly increases the labeled set, which is finite.",
        complexityRationale:
            "Scoring all points in each round costs O(n * d), and at most maxRounds rounds run, giving O(rounds * n * d). Storing the points is O(n * d) and the label vector is O(n).",
        uses: [
            "Bootstrapping classifiers when labeling is expensive",
            "Pseudo-labeling in speech and image recognition pipelines",
            "Propagating a few expert annotations through a large corpus",
        ],
        references: [
            "Lee, Pseudo-Label: The Simple and Efficient Semi-Supervised Learning Method for Deep Neural Networks, ICML Workshop 2013",
            "Yarowsky, Unsupervised Word Sense Disambiguation Rivaling Supervised Methods, ACL 1995",
            "Chapelle, Scholkopf, and Zien, Semi-Supervised Learning, MIT Press 2006",
        ],
        workedExample:
            "Two labeled points sit at (2, 2) and (-2, -2). An unlabeled point at (2.5, 1.7) is about 0.58 from the positive center and 4.9 from the negative one, so its confidence gap is large and it joins the positive class. A point near the origin has almost equal distances, so its gap is small and it waits until the centers have moved.",
    },
    id: "self-training",
    name: "Self-Training",
    category: "ml-ai",
    complexity: { time: "O(rounds * n * d)", space: "O(n * d)" },
    defaultInput: {
        points: [
            [2.1, 2.0],
            [1.8, 2.4],
            [2.5, 1.7],
            [1.6, 1.9],
            [2.3, 2.6],
            [0.3, -0.2],
            [-2.2, -1.8],
            [-1.7, -2.3],
            [-2.4, -1.6],
            [-1.8, -2.6],
            [-2.1, -2.1],
            [-0.4, 0.4],
        ],
        labels: [1, 0, 0, 0, 0, 0, -1, 0, 0, 0, 0, 0],
        threshold: 0.2,
        perRound: 3,
        maxRounds: 5,
    },
    visualType: "point",
    run,
    pseudocode: [
        "start from the small labeled set and the pool of unlabeled points",
        "estimate each class center from its labeled points",
        "score every unlabeled point by its distance to the two centers",
        "assign pseudo-labels to the most confident points",
        "add them to the labeled set",
        "re-estimate the class centers",
        "repeat until no confident point remains",
        "done: report the final centers and labels",
    ],
};

export default module;
