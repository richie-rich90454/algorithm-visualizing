/**
 * learning-vector-quantization.ts - Learning Vector Quantization (LVQ1)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * LVQ is a competitive classifier that keeps a small set of labeled
 * prototypes. For each training sample it finds the nearest prototype and
 * moves it: toward the sample when the labels agree, and away from it when
 * they disagree. Over several epochs the prototypes settle near class
 * boundaries and predict a label by nearest-neighbor voting.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(epochs * n * k * d) for n samples, k prototypes, d features
 *   Space: O(k * d) for the prototypes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Samples and prototypes are nodes in the feature plane.
 *   - The nearest prototype is highlighted and linked to the current sample.
 *   - meta carries the prototype coordinates, epoch, rate, and accuracy.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Sample {
    x: number;
    y: number;
    label: number;
}

/** Squared Euclidean distance between a sample and a prototype. */
function distance2(s: Sample, p: Sample): number {
    const dx = s.x - p.x;
    const dy = s.y - p.y;
    return dx * dx + dy * dy;
}

/** Index of the closest prototype. */
function nearest(s: Sample, prototypes: Sample[]): number {
    let best = 0;
    let bestDistance = Infinity;
    for (let j = 0; j < prototypes.length; j += 1) {
        const d = distance2(s, prototypes[j] as Sample);
        if (d < bestDistance) {
            bestDistance = d;
            best = j;
        }
    }
    return best;
}

/** Fraction of samples that the nearest prototype classifies correctly. */
function accuracy(samples: Sample[], prototypes: Sample[]): number {
    if (samples.length === 0 || prototypes.length === 0) {
        return 0;
    }
    let correct = 0;
    for (const s of samples) {
        const p = prototypes[nearest(s, prototypes)] as Sample;
        if (p.label === s.label) {
            correct += 1;
        }
    }
    return correct / samples.length;
}

/** Draw samples and prototypes, linking the current sample to its nearest prototype. */
function makeEntities(
    samples: Sample[],
    prototypes: Sample[],
    current: number,
    nearestIndex: number,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = [];
    samples.forEach((s, i) => {
        entities.push({
            id: `s-${i}`,
            type: "node",
            label: `${s.label > 0 ? "+" : "-"}`,
            value: [s.x, s.y, s.label],
            state: (i === current ? "comparing" : "visited") as EntityState,
            x: s.x,
            y: s.y,
            width: 0,
            height: 0,
            metadata: { index: i, kind: "sample", label: s.label },
        });
    });
    prototypes.forEach((p, j) => {
        entities.push({
            id: `p-${j}`,
            type: "node",
            label: `P${j}${p.label > 0 ? "+" : "-"}`,
            value: [p.x, p.y, p.label],
            state: (j === nearestIndex ? "pivot" : "active") as EntityState,
            x: p.x,
            y: p.y,
            width: 0,
            height: 0,
            metadata: { index: j, kind: "prototype", label: p.label },
        });
    });
    const edges: VisualEdge[] = [];
    if (current >= 0 && nearestIndex >= 0) {
        edges.push({
            id: `link-${current}`,
            sourceId: `s-${current}`,
            targetId: `p-${nearestIndex}`,
            label: "",
            state: "path",
            directed: true,
        });
    }
    return { entities, edges };
}

/** Flatten prototypes into a numeric array for meta. */
function flatten(prototypes: Sample[]): number[] {
    return prototypes.flatMap((p) => [p.x, p.y, p.label]);
}

/** The LVQ generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            samples?: number[][];
            prototypes?: number[][];
            epochs?: number;
            lr?: number;
        } | null) ?? {};
    const rawSamples =
        Array.isArray(task.samples) && task.samples.length > 0
            ? task.samples
            : [
                  [0.2, 0.1, 1],
                  [0.3, 0.2, 1],
                  [-0.2, -0.1, -1],
                  [0.8, 0.9, 1],
                  [0.9, 1.0, -1],
                  [0.2, 0.2, -1],
              ];
    const rawPrototypes =
        Array.isArray(task.prototypes) && task.prototypes.length > 0
            ? task.prototypes
            : [
                  [0, 0, 1],
                  [1, 1, -1],
              ];
    const samples: Sample[] = rawSamples.map((row) => ({
        x: Number(row[0] ?? 0),
        y: Number(row[1] ?? 0),
        label: Number(row[2] ?? 1) >= 0 ? 1 : -1,
    }));
    const prototypes: Sample[] = rawPrototypes.map((row) => ({
        x: Number(row[0] ?? 0),
        y: Number(row[1] ?? 0),
        label: Number(row[2] ?? 1) >= 0 ? 1 : -1,
    }));
    // shortcut: epochs capped at 50 to bound the frame count, raise when long runs are needed
    const epochs = Math.max(1, Math.min(50, Math.floor(Number(task.epochs ?? 4)) || 4));
    const lr0 = Number.isFinite(Number(task.lr)) ? Math.max(1e-6, Number(task.lr)) : 0.5;

    let step = 0;
    let lr = lr0;
    const initial = makeEntities(samples, prototypes, -1, -1);

    yield {
        stepNumber: step,
        entities: initial.entities,
        edges: initial.edges,
        description: `Initialize ${prototypes.length} prototypes and learning rate ${lr}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: {
            epoch: 0,
            lr,
            accuracy: accuracy(samples, prototypes),
            prototypes: flatten(prototypes),
            updates: 0,
            nearest: -1,
            index: -1,
        },
    };
    step += 1;

    let updates = 0;
    for (let epoch = 0; epoch < epochs; epoch += 1) {
        const epochView = makeEntities(samples, prototypes, -1, -1);
        yield {
            stepNumber: step,
            entities: epochView.entities,
            edges: epochView.edges,
            description: `Epoch ${epoch + 1} of ${epochs} with learning rate ${lr.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "point",
            meta: {
                epoch,
                lr,
                accuracy: accuracy(samples, prototypes),
                prototypes: flatten(prototypes),
                updates,
                nearest: -1,
                index: -1,
            },
        };
        step += 1;

        for (let i = 0; i < samples.length; i += 1) {
            const s = samples[i] as Sample;
            const selectView = makeEntities(samples, prototypes, i, -1);
            yield {
                stepNumber: step,
                entities: selectView.entities,
                edges: selectView.edges,
                description: `Visit sample ${i + 1} labeled ${s.label} at (${s.x}, ${s.y}).`,
                codeLineNumber: 2,
                layout: "point",
                meta: {
                    epoch,
                    lr,
                    accuracy: accuracy(samples, prototypes),
                    prototypes: flatten(prototypes),
                    updates,
                    nearest: -1,
                    index: i,
                },
            };
            step += 1;

            const j = nearest(s, prototypes);
            const p = prototypes[j] as Sample;
            const nearestView = makeEntities(samples, prototypes, i, j);
            yield {
                stepNumber: step,
                entities: nearestView.entities,
                edges: nearestView.edges,
                description: `Nearest prototype is P${j} at (${p.x.toFixed(3)}, ${p.y.toFixed(3)}) with label ${p.label}.`,
                codeLineNumber: 3,
                layout: "point",
                meta: {
                    epoch,
                    lr,
                    accuracy: accuracy(samples, prototypes),
                    prototypes: flatten(prototypes),
                    updates,
                    nearest: j,
                    index: i,
                },
            };
            step += 1;

            const dx = s.x - p.x;
            const dy = s.y - p.y;
            if (p.label === s.label) {
                p.x += lr * dx;
                p.y += lr * dy;
                updates += 1;
                const view = makeEntities(samples, prototypes, i, j);
                yield {
                    stepNumber: step,
                    entities: view.entities,
                    edges: view.edges,
                    description: `Labels agree, so move P${j} toward the sample to (${p.x.toFixed(4)}, ${p.y.toFixed(4)}).`,
                    codeLineNumber: 4,
                    layout: "point",
                    meta: {
                        epoch,
                        lr,
                        accuracy: accuracy(samples, prototypes),
                        prototypes: flatten(prototypes),
                        updates,
                        nearest: j,
                        index: i,
                    },
                };
            } else {
                p.x -= lr * dx;
                p.y -= lr * dy;
                updates += 1;
                const view = makeEntities(samples, prototypes, i, j);
                yield {
                    stepNumber: step,
                    entities: view.entities,
                    edges: view.edges,
                    description: `Labels differ, so move P${j} away from the sample to (${p.x.toFixed(4)}, ${p.y.toFixed(4)}).`,
                    codeLineNumber: 5,
                    layout: "point",
                    meta: {
                        epoch,
                        lr,
                        accuracy: accuracy(samples, prototypes),
                        prototypes: flatten(prototypes),
                        updates,
                        nearest: j,
                        index: i,
                    },
                };
            }
            step += 1;
        }

        lr = lr0 / (1 + epoch + 1);
        const rateView = makeEntities(samples, prototypes, -1, -1);
        yield {
            stepNumber: step,
            entities: rateView.entities,
            edges: rateView.edges,
            description: `End of epoch ${epoch + 1}: shrink the learning rate to ${lr.toFixed(4)}.`,
            codeLineNumber: 6,
            layout: "point",
            meta: {
                epoch,
                lr,
                accuracy: accuracy(samples, prototypes),
                prototypes: flatten(prototypes),
                updates,
                nearest: -1,
                index: -1,
            },
        };
        step += 1;
    }

    const finalView = makeEntities(samples, prototypes, -1, -1);
    yield {
        stepNumber: step,
        entities: finalView.entities,
        edges: finalView.edges,
        description: `Finished after ${updates} prototype moves with accuracy ${accuracy(samples, prototypes).toFixed(4)}.`,
        codeLineNumber: 7,
        layout: "point",
        meta: {
            epoch: epochs,
            lr,
            accuracy: accuracy(samples, prototypes),
            prototypes: flatten(prototypes),
            updates,
            nearest: -1,
            index: -1,
            converged: true,
        },
    };
}

/** The LVQ module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Keep a few labeled representatives in the feature space. When a new point arrives, find the closest representative and nudge it: pull it closer if they share a label, push it away if they disagree. Repeating this shapes the representatives into class regions, and predicting a label is just finding the nearest one.",
        invariants: [
            "Every update moves exactly one prototype.",
            "A prototype moves toward a sample of its own class and away from a sample of another class.",
            "The learning rate is positive and shrinks over the epochs, so later updates are smaller.",
        ],
        correctness:
            "The LVQ1 update follows the gradient of a piecewise objective that rewards correct nearest-prototype assignments and penalizes wrong ones. With a decreasing learning rate that satisfies the usual stochastic approximation conditions, the prototypes converge to a locally optimal quantization of the class-conditional distributions. Prediction by nearest prototype then implements a Voronoi partition with one label per cell.",
        complexityRationale:
            "For each of n samples the algorithm scans k prototypes in d dimensions, so one epoch is O(n k d). Storing the prototypes needs O(k d) space.",
        uses: [
            "Fast prototype-based classification with interpretable representatives",
            "Vector quantization for compression and codebook design",
            "Online adaptation when classes arrive in a stream",
        ],
        references: [
            "Kohonen, Learning Vector Quantization for Pattern Recognition, 1986",
            "Kohonen, Self-Organizing Maps, Chapter 6, 2001",
        ],
        workedExample:
            "With prototypes P0 = (0, 0) labeled +1 and P1 = (1, 1) labeled -1, the sample (0.8, 0.9) labeled +1 is closest to P1. Since the labels differ, the learning rate 0.5 pushes P1 away from the sample to (1.1, 1.05). The next sample (0.9, 1.0) labeled -1 is again closest to P1, but now the labels agree, so P1 moves back toward it.",
    },
    id: "learning-vector-quantization",
    name: "Learning Vector Quantization",
    category: "ml-ai",
    complexity: { time: "O(epochs * n * k * d)", space: "O(k * d)" },
    defaultInput: {
        samples: [
            [0.2, 0.1, 1],
            [0.3, 0.2, 1],
            [-0.2, -0.1, -1],
            [0.8, 0.9, 1],
            [0.9, 1.0, -1],
            [0.2, 0.2, -1],
        ],
        prototypes: [
            [0, 0, 1],
            [1, 1, -1],
        ],
        epochs: 4,
        lr: 0.5,
    },
    visualType: "point",
    run,
    pseudocode: [
        "initialize labeled prototypes and the learning rate",
        "for each training epoch",
        "for each labeled sample x",
        "find the prototype p closest to x",
        "if p shares the label of x, move p toward x",
        "otherwise move p away from x",
        "shrink the learning rate at the end of the epoch",
        "done: report the prototypes and their accuracy",
    ],
};

export default module;
