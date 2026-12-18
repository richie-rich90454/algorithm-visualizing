/**
 * grad-cam.ts - Gradient-weighted Class Activation Mapping
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Grad-CAM explains a convolutional classifier by asking which spatial
 * locations mattered for a chosen class. It backpropagates the class score to
 * the last feature map, averages the gradient over space to obtain one weight
 * per channel, combines the channels with those weights, and keeps only the
 * positive part. The result is a coarse heatmap that highlights the evidence
 * the network used, without retraining or changing the architecture.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(channels * positions) for one forward and backward pass
 *   Space: O(channels * positions) for the maps and the heatmap
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the feature maps, the classifier weights, the score
 *     contributions, the channel weights, and the heatmap at each stage.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    featureMaps?: number[][];
    classifierWeights?: number[][];
    rows?: number;
    cols?: number;
}

function bars(values: number[], labels: string[], states: EntityState[]): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: labels[index] ?? value.toFixed(4),
        value,
        state: states[index] ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** The Grad-CAM generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const featureMaps =
        Array.isArray(task.featureMaps) && task.featureMaps.length > 0
            ? task.featureMaps.map((map) => map.slice())
            : [
                  [0.5, 0.8, 0.2, 0.1, 0.9, 0.4, 0.3, 0.6, 0.7],
                  [0.2, 0.1, 0.5, 0.8, 0.4, 0.9, 0.6, 0.3, 0.2],
              ];
    const classifierWeights =
        Array.isArray(task.classifierWeights) &&
        task.classifierWeights.length === featureMaps.length
            ? task.classifierWeights.map((map) => map.slice())
            : [
                  [0.5, -0.2, 0.1, 0.3, 0.6, -0.4, 0.2, 0.1, 0.5],
                  [-0.3, 0.4, 0.2, -0.1, 0.5, 0.3, -0.2, 0.6, 0.1],
              ];
    const channels = featureMaps.length;
    const positions = Math.min(...featureMaps.map((map) => map.length));
    const rows = typeof task.rows === "number" && task.rows > 0 ? Math.floor(task.rows) : 3;
    const cols =
        typeof task.cols === "number" && task.cols > 0
            ? Math.floor(task.cols)
            : Math.max(1, Math.ceil(positions / 3));

    const flatFeatures: number[] = [];
    const flatWeights: number[] = [];
    for (let c = 0; c < channels; c += 1) {
        for (let p = 0; p < positions; p += 1) {
            flatFeatures.push(featureMaps[c]![p]!);
            flatWeights.push(classifierWeights[c]?.[p] ?? 0);
        }
    }
    const label = (c: number, p: number): string => `c${c} p${p}`;
    const flatLabels = Array.from({ length: channels }, (_v, c) =>
        Array.from({ length: positions }, (_w, p) => label(c, p)),
    ).flat();

    let score = 0;
    for (let i = 0; i < flatFeatures.length; i += 1) score += flatFeatures[i]! * flatWeights[i]!;
    const contributions = flatFeatures.map((value, i) => value * flatWeights[i]!);

    const alpha = Array.from({ length: channels }, (_v, c) => {
        let sum = 0;
        for (let p = 0; p < positions; p += 1) sum += classifierWeights[c]?.[p] ?? 0;
        return positions > 0 ? sum / positions : 0;
    });

    const weightedSum = new Array<number>(positions).fill(0);
    for (let c = 0; c < channels; c += 1) {
        for (let p = 0; p < positions; p += 1) {
            weightedSum[p] = (weightedSum[p] ?? 0) + alpha[c]! * featureMaps[c]![p]!;
        }
    }
    const relu = weightedSum.map((value) => Math.max(0, value));
    const max = relu.length > 0 ? Math.max(...relu) : 0;
    const min = relu.length > 0 ? Math.min(...relu) : 0;
    const heatmap = relu.map((value) => (max - min > 1e-12 ? (value - min) / (max - min) : 0));

    const base = {
        rows,
        cols,
        channels,
        positions,
        featureMaps: featureMaps.map((map) => map.slice()),
        classifierWeights: classifierWeights.map((map) => map.slice()),
        score,
        alpha: alpha.slice(),
        weightedSum: weightedSum.slice(),
        relu: relu.slice(),
        heatmap: heatmap.slice(),
    };
    let step = 0;
    yield {
        stepNumber: step,
        entities: bars(
            flatFeatures,
            flatLabels,
            new Array<EntityState>(flatFeatures.length).fill("idle"),
        ),
        edges: [],
        description: `Read ${channels} feature maps of ${rows} by ${cols} positions and the classifier weights.`,
        codeLineNumber: 0,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            flatWeights,
            flatLabels,
            new Array<EntityState>(flatWeights.length).fill("comparing"),
        ),
        edges: [],
        description: "Classifier weights for the chosen class, one entry per channel and position.",
        codeLineNumber: 1,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            contributions,
            flatLabels,
            new Array<EntityState>(contributions.length).fill("active"),
        ),
        edges: [],
        description: `Forward pass: the class score is the sum of the contributions, ${score.toFixed(6)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            flatWeights,
            flatLabels,
            new Array<EntityState>(flatWeights.length).fill("highlight"),
        ),
        edges: [],
        description:
            "Backward pass: the gradient of the score with respect to each feature is its classifier weight.",
        codeLineNumber: 2,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            alpha,
            alpha.map((_v, c) => `alpha ${c}`),
            new Array<EntityState>(channels).fill("pivot"),
        ),
        edges: [],
        description: "Average each channel's gradient over space to get the channel weights.",
        codeLineNumber: 3,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            weightedSum,
            weightedSum.map((_v, p) => `p${p}`),
            new Array<EntityState>(positions).fill("active"),
        ),
        edges: [],
        description: "Weight every feature map by its channel weight and sum over channels.",
        codeLineNumber: 4,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            relu,
            relu.map((_v, p) => `relu p${p}`),
            relu.map((v) => (v > 0 ? "sorted" : "idle") as EntityState),
        ),
        edges: [],
        description: "Apply ReLU so only locations that support the class survive.",
        codeLineNumber: 5,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            heatmap,
            heatmap.map((_v, p) => `heat p${p}`),
            new Array<EntityState>(positions).fill("visited"),
        ),
        edges: [],
        description: "Normalize the surviving values to the unit interval to obtain the heatmap.",
        codeLineNumber: 6,
        layout: "array",
        meta: base,
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: bars(
            heatmap,
            heatmap.map((_v, p) => `cam p${p}`),
            new Array<EntityState>(positions).fill("sorted"),
        ),
        edges: [],
        description: `Done: heatmap peak ${max.toFixed(4)} at position ${heatmap.indexOf(1)} with channel weights ${alpha.map((a) => a.toFixed(3)).join(", ")}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { ...base, peak: max },
    };
}

/** The Grad-CAM module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A convolutional feature map keeps spatial structure, but a classifier usually collapses it into one score. The gradient of that score with respect to the map says which entries would raise the score if they grew, and averaging the gradient within a channel summarizes how much that channel matters. Multiplying back by the channel's activations and clipping negatives paints the regions that pushed the score up.",
        invariants: [
            "The channel weight is the spatial mean of the gradient for that channel.",
            "Every heatmap value is nonnegative and lies in the unit interval.",
            "For a linear score the gradient with respect to each feature equals its classifier weight.",
        ],
        correctness:
            "Because the score is linear in the feature map, its gradient at position p of channel c is exactly the classifier weight V(c,p), and the channel weight is the mean of those entries. The weighted sum is a first-order surrogate of the score, and the ReLU keeps only the terms that increase it. Normalizing by the observed range is a monotone rescaling, so it preserves the order of the heatmap values.",
        complexityRationale:
            "One forward pass multiplies the channels times positions entries, and one backward pass has the same size, so the work is O(channels * positions). Storing the maps, weights, and derived heatmaps is the same order.",
        uses: [
            "Debugging image classifiers that focus on the wrong region",
            "Communicating model evidence to domain experts",
            "Weakly supervised localization without bounding boxes",
        ],
        references: [
            "R. R. Selvaraju, M. Cogswell, A. Das, R. Vedantam, D. Parikh, and D. Batra, Grad-CAM: Visual Explanations from Deep Networks via Gradient-based Localization, ICCV 2017",
            "K. Simonyan, A. Vedaldi, and A. Zisserman, Deep Inside Convolutional Networks, BMVC 2014",
        ],
        workedExample:
            "Take one channel with feature map 1, 2, 3 and classifier weights 0.5, 0.5, 0.5. The score is 3 and the channel weight is 0.5. Weighting the map gives 0.5, 1, 1.5, and after ReLU and normalization the heatmap is 0, 0.5, 1, identifying the third position as the strongest evidence.",
    },
    id: "grad-cam",
    name: "Grad-CAM",
    category: "ml-ai",
    complexity: { time: "O(channels * positions)", space: "O(channels * positions)" },
    defaultInput: {
        featureMaps: [
            [0.5, 0.8, 0.2, 0.1, 0.9, 0.4, 0.3, 0.6, 0.7],
            [0.2, 0.1, 0.5, 0.8, 0.4, 0.9, 0.6, 0.3, 0.2],
        ],
        classifierWeights: [
            [0.5, -0.2, 0.1, 0.3, 0.6, -0.4, 0.2, 0.1, 0.5],
            [-0.3, 0.4, 0.2, -0.1, 0.5, 0.3, -0.2, 0.6, 0.1],
        ],
        rows: 3,
        cols: 3,
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the feature maps A(c,p), classifier weights V(c,p), and grid shape",
        "compute the class score as the sum of V(c,p) times A(c,p)",
        "backpropagate: the gradient of the score with respect to A(c,p) is V(c,p)",
        "average the gradient over spatial positions to get each channel weight alpha(c)",
        "weight every feature map by its alpha and sum over channels",
        "apply ReLU to keep only features that support the class",
        "normalize the heatmap to the unit interval",
        "done: report the heatmap and the channel weights",
    ],
};

export default module;
