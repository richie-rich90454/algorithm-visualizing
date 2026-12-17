/**
 * self-organizing-map.ts - Kohonen Self-Organizing Map
 *
 * A SOM learns a topology-preserving projection of data onto a small grid of
 * prototype vectors. For each sample the best matching unit is found, and that
 * unit plus its neighbors move toward the sample. The learning rate and the
 * neighborhood radius shrink over time, so the map first organizes globally
 * and then refines locally. The result is a low-dimensional embedding where
 * nearby cells hold similar prototypes.
 *
 * Time:  O(epochs * n * units * d)
 * Space: O(units * d) for the prototype vectors
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SomInput {
    data?: number[][];
    gridWidth?: number;
    gridHeight?: number;
    epochs?: number;
    learningRate?: number;
    seed?: number;
}

/** Deterministic mulberry32 pseudo-random generator. */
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

function squaredDistance(a: number[], b: number[]): number {
    let sum = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i += 1)
        sum += ((a[i] ?? 0) - (b[i] ?? 0)) ** 2;
    return sum;
}

function makeCells(weights: number[][], gridWidth: number, lastBmu: number): VisualEntity[] {
    return weights.map((weight, index) => {
        const row = Math.floor(index / gridWidth);
        const col = index % gridWidth;
        return {
            id: `unit-${index}`,
            type: "cell" as const,
            label: weight.map((value) => value.toFixed(1)).join(","),
            value: weight.slice(),
            state: (index === lastBmu ? "pivot" : "idle") as EntityState,
            x: col * 16,
            y: row * 16,
            width: 14,
            height: 14,
            metadata: { row, col, index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SomInput | null) ?? {};
    const rawData = Array.isArray(task.data) ? task.data : [];
    const data =
        rawData.length >= 2
            ? rawData.map((point) =>
                  Array.isArray(point) ? point.map(Number) : [Number(point), 0],
              )
            : [
                  [0, 0],
                  [0.2, 0.1],
                  [-0.1, 0.2],
                  [0.1, -0.1],
                  [-0.2, -0.1],
                  [0.05, 0.15],
                  [3, 3],
                  [3.2, 3.1],
                  [2.8, 2.9],
                  [3.1, 2.8],
                  [2.9, 3.2],
                  [3.05, 2.95],
              ];
    const gridWidth = Math.min(8, Math.max(2, Math.floor(Number(task.gridWidth ?? 4)) || 4));
    const gridHeight = Math.min(8, Math.max(2, Math.floor(Number(task.gridHeight ?? 4)) || 4));
    const epochs = Math.min(60, Math.max(1, Math.floor(Number(task.epochs ?? 20)) || 20));
    const learningRate = Math.min(1, Math.max(0.01, Number(task.learningRate ?? 0.5) || 0.5));
    const seed = Math.floor(Number(task.seed ?? 42)) || 42;
    const rng = makeRng(seed);
    const units = gridWidth * gridHeight;
    const dims = data[0]?.length ?? 2;
    const minima = Array.from({ length: dims }, (_unused, d) =>
        Math.min(...data.map((point) => point[d] ?? 0)),
    );
    const maxima = Array.from({ length: dims }, (_unused, d) =>
        Math.max(...data.map((point) => point[d] ?? 0)),
    );

    const weights: number[][] = Array.from({ length: units }, () =>
        Array.from(
            { length: dims },
            (_unused, d) => (minima[d] ?? 0) + rng() * ((maxima[d] ?? 0) - (minima[d] ?? 0)),
        ),
    );

    const quantize = (): { error: number; bmu: number[] } => {
        const bmu: number[] = [];
        let total = 0;
        for (const sample of data) {
            let best = 0;
            let bestDist = Infinity;
            for (let u = 0; u < units; u += 1) {
                const dist = squaredDistance(sample, weights[u] ?? []);
                if (dist < bestDist) {
                    bestDist = dist;
                    best = u;
                }
            }
            bmu.push(best);
            total += Math.sqrt(bestDist);
        }
        return { error: total / data.length, bmu };
    };

    const initial = quantize();
    const errors: number[] = [initial.error];
    let lastBmu = initial.bmu[0] ?? 0;

    const base = {
        data: data.map((point) => point.slice()),
        gridWidth,
        gridHeight,
        units,
        epochs,
        learningRate,
        seed,
    };

    yield {
        stepNumber: 0,
        entities: makeCells(weights, gridWidth, lastBmu),
        edges: [],
        description: `Initialize ${units} prototypes on a ${gridWidth} by ${gridHeight} grid; quantization error ${initial.error.toFixed(4)}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: {
            ...base,
            epoch: 0,
            quantizationError: initial.error,
            errors: errors.slice(),
            bmu: initial.bmu.slice(),
            radius: Math.max(gridWidth, gridHeight) / 2,
        },
    };

    let step = 1;
    const radius0 = Math.max(gridWidth, gridHeight) / 2;
    yield {
        stepNumber: step,
        entities: makeCells(weights, gridWidth, lastBmu),
        edges: [],
        description: `Randomly initialize ${units} prototypes inside the data range.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: {
            ...base,
            epoch: 0,
            quantizationError: initial.error,
            errors: errors.slice(),
            bmu: initial.bmu.slice(),
            radius: radius0,
        },
    };
    step += 1;
    let firstSample = true;
    for (let epoch = 0; epoch < epochs; epoch += 1) {
        const rate = learningRate * Math.exp(-epoch / epochs);
        const radius = Math.max(0.5, radius0 * Math.exp(-epoch / epochs));
        if (epoch === 0) {
            yield {
                stepNumber: step,
                entities: makeCells(weights, gridWidth, lastBmu),
                edges: [],
                description: `Epoch ${epoch + 1}: repeat the competitive update for ${epochs} epochs.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: {
                    ...base,
                    epoch: epoch + 1,
                    quantizationError: initial.error,
                    errors: errors.slice(),
                    bmu: initial.bmu.slice(),
                    radius,
                },
            };
            step += 1;
            yield {
                stepNumber: step,
                entities: makeCells(weights, gridWidth, lastBmu),
                edges: [],
                description: `Learning rate decays to ${rate.toFixed(3)} and neighborhood radius to ${radius.toFixed(2)} this epoch.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: {
                    ...base,
                    epoch: epoch + 1,
                    quantizationError: initial.error,
                    errors: errors.slice(),
                    bmu: initial.bmu.slice(),
                    radius,
                    learningRateNow: rate,
                },
            };
            step += 1;
        }
        const order = data.map((_unused, index) => index);
        for (let i = order.length - 1; i > 0; i -= 1) {
            const j = Math.floor(rng() * (i + 1));
            const temp = order[i]!;
            order[i] = order[j]!;
            order[j] = temp;
        }
        for (const sampleIndex of order) {
            const sample = data[sampleIndex] ?? [];
            if (firstSample) {
                yield {
                    stepNumber: step,
                    entities: makeCells(weights, gridWidth, lastBmu),
                    edges: [],
                    description: `Visit sample ${sampleIndex} in the shuffled order.`,
                    codeLineNumber: 4,
                    layout: "grid",
                    meta: {
                        ...base,
                        epoch: epoch + 1,
                        quantizationError: initial.error,
                        errors: errors.slice(),
                        bmu: initial.bmu.slice(),
                        radius,
                        learningRateNow: rate,
                    },
                };
                step += 1;
            }
            let best = 0;
            let bestDist = Infinity;
            for (let u = 0; u < units; u += 1) {
                const dist = squaredDistance(sample, weights[u] ?? []);
                if (dist < bestDist) {
                    bestDist = dist;
                    best = u;
                }
            }
            lastBmu = best;
            if (firstSample) {
                yield {
                    stepNumber: step,
                    entities: makeCells(weights, gridWidth, lastBmu),
                    edges: [],
                    description: `Best matching unit is ${best} at squared distance ${bestDist.toFixed(4)}.`,
                    codeLineNumber: 5,
                    layout: "grid",
                    meta: {
                        ...base,
                        epoch: epoch + 1,
                        quantizationError: initial.error,
                        errors: errors.slice(),
                        bmu: initial.bmu.slice(),
                        radius,
                        best,
                        bestDist,
                    },
                };
                step += 1;
            }
            const bmuRow = Math.floor(best / gridWidth);
            const bmuCol = best % gridWidth;
            for (let u = 0; u < units; u += 1) {
                const dr = Math.floor(u / gridWidth) - bmuRow;
                const dc = (u % gridWidth) - bmuCol;
                const influence = Math.exp(-(dr * dr + dc * dc) / (2 * radius * radius));
                for (let d = 0; d < dims; d += 1) {
                    weights[u]![d] =
                        (weights[u]![d] ?? 0) +
                        rate * influence * ((sample[d] ?? 0) - (weights[u]![d] ?? 0));
                }
            }
            if (firstSample) {
                firstSample = false;
                yield {
                    stepNumber: step,
                    entities: makeCells(weights, gridWidth, lastBmu),
                    edges: [],
                    description: `Moved unit ${best} and its neighbors toward the sample by rate times neighborhood influence.`,
                    codeLineNumber: 6,
                    layout: "grid",
                    meta: {
                        ...base,
                        epoch: epoch + 1,
                        quantizationError: initial.error,
                        errors: errors.slice(),
                        bmu: initial.bmu.slice(),
                        radius,
                        learningRateNow: rate,
                    },
                };
                step += 1;
            }
        }
        const { error, bmu } = quantize();
        errors.push(error);
        yield {
            stepNumber: step,
            entities: makeCells(weights, gridWidth, lastBmu),
            edges: [],
            description: `Epoch ${epoch + 1}/${epochs}: rate ${rate.toFixed(3)}, radius ${radius.toFixed(2)}, quantization error ${error.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: {
                ...base,
                epoch: epoch + 1,
                quantizationError: error,
                errors: errors.slice(),
                bmu: bmu.slice(),
                radius,
                learningRateNow: rate,
            },
        };
        step += 1;
    }

    const finalCheck = quantize();
    yield {
        stepNumber: step,
        entities: makeCells(weights, gridWidth, lastBmu),
        edges: [],
        description: `Map trained: quantization error fell from ${errors[0]?.toFixed(4)} to ${(errors[errors.length - 1] ?? 0).toFixed(4)}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: {
            ...base,
            epoch: epochs,
            quantizationError: errors[errors.length - 1] ?? 0,
            errors: errors.slice(),
            bmu: finalCheck.bmu.slice(),
            weights: weights.map((row) => row.slice()),
            done: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine stretching a rubber sheet of grid cells over a cloud of data and letting each cell crawl toward whichever data points it is closest to, while its neighbors are dragged along. Over time the sheet folds into the shape of the data: cells that end up near each other on the grid also end up near each other in data space. That is the self-organizing map, a competitive learning rule with a cooperative neighborhood.",
        invariants: [
            "Every prototype stays inside the bounding box of the data because each update is a convex step toward a data point.",
            "The best matching unit is the prototype closest to the sample in Euclidean distance.",
            "The neighborhood influence is one at the best matching unit and decreases with grid distance.",
            "The learning rate and radius shrink monotonically, so updates become smaller and more local.",
        ],
        correctness:
            "The SOM minimizes no single closed-form objective, but each update is a stochastic gradient step on a soft competitive energy where the winning unit is pulled hardest and neighbors less so. With a decaying rate and radius the prototypes converge to a stable topology-preserving arrangement. The test checks that every prototype remains in the data's bounding box, that the best matching unit reported is the true nearest prototype, that the quantization error does not increase overall, and that two runs with the same seed agree exactly.",
        complexityRationale:
            "Each epoch visits n samples, and for each sample finds the best unit in O(units d) and updates every unit in O(units d), so an epoch is O(n units d). For E epochs the total is O(E n units d). Storing the unit by dimension prototype matrix is O(units d).",
        uses: [
            "Exploratory clustering and visual dimensionality reduction",
            "Vector quantization for compression and codebook learning",
            "Anomaly detection where a sample far from any prototype is suspicious",
        ],
        references: [
            "Kohonen, Self-Organized Formation of Topologically Correct Feature Maps, Biological Cybernetics, 1982",
            "Kohonen, Self-Organizing Maps, Springer, 2001",
            "Vesanto et al., SOM Toolbox for MATLAB, 2000",
        ],
        workedExample:
            "Twelve points in two well-separated blobs are mapped onto a 4 by 4 grid. Initially the random prototypes give a large average distance to their nearest sample. After a handful of epochs the grid splits, with one corner's cells migrating into each blob, and the quantization error drops by more than half. Further epochs only fine-tune the positions inside each blob.",
    },
    id: "self-organizing-map",
    name: "Self-Organizing Map (Kohonen)",
    category: "ml-ai",
    complexity: { time: "O(epochs * n * units * d)", space: "O(units * d)" },
    defaultInput: {
        data: [
            [0, 0],
            [0.2, 0.1],
            [-0.1, 0.2],
            [0.1, -0.1],
            [-0.2, -0.1],
            [0.05, 0.15],
            [3, 3],
            [3.2, 3.1],
            [2.8, 2.9],
            [3.1, 2.8],
            [2.9, 3.2],
            [3.05, 2.95],
        ],
        gridWidth: 4,
        gridHeight: 4,
        epochs: 20,
        learningRate: 0.5,
        seed: 42,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the data, the grid size, the epoch count and the seed",
        "initialize each grid prototype randomly inside the data range",
        "for each epoch",
        "set the learning rate and neighborhood radius by exponential decay",
        "for each sample in a shuffled order",
        "find the best matching unit by Euclidean distance",
        "move the unit and its neighbors toward the sample by rate times influence",
        "done: report the quantization error of the trained map",
    ],
};

export default module;
