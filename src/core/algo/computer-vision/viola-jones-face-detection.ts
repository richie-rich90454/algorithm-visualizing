/**
 * viola-jones-face-detection.ts - Viola-Jones Cascade Detection
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Viola-Jones detector slides a fixed-size window over an image and runs
 * a cascade of boosted stages on each position. A stage is a weighted vote of
 * simple Haar-like features: rectangle differences that compare the mean
 * brightness of adjacent regions. The integral image makes each rectangle sum
 * four lookups, so thousands of features are cheap. Almost every window is
 * rejected by the first stage, and only windows that survive every stage are
 * reported as detections.
 *
 *   integral[r][c] = I[r][c] + integral[r-1][c] + integral[r][c-1] - integral[r-1][c-1]
 *   rectangle(r1, c1, r2, c2) = S[r2][c2] - S[r1-1][c2] - S[r2][c1-1] + S[r1-1][c1-1]
 *   vote = polarity * (feature - threshold) > 0 ? +1 : -1
 *   stage score = sum of weight * vote; reject if score < stage threshold
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W H + windows * features) for W x H pixels
 *   Space: O(W H) for the integral image
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per pixel, labeled with its intensity or integral value.
 *   - The current window is YELLOW (comparing); region A is PINK (highlight)
 *     and region B is BLUE (active).
 *   - A detected window turns GREEN (sorted); a rejected one turns RED (error).
 *   - meta carries the integral image, the window position, the feature value,
 *     the stage score, the detections, and the evaluation counters.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type FeatureKind = "vertical" | "horizontal" | "center";

interface Classifier {
    feature: FeatureKind;
    weight: number;
    threshold: number;
    polarity: 1 | -1;
}

interface Stage {
    threshold: number;
    classifiers: Classifier[];
}

interface Task {
    image: number[][];
    window: number;
    stride: number;
    stages: Stage[];
}

const DEFAULT_IMAGE: number[][] = Array.from({ length: 8 }, (_, row) =>
    Array.from({ length: 8 }, (_, col) => (row >= 2 && row <= 5 && col >= 2 && col <= 5 ? 200 : 40)),
);

const DEFAULT_STAGES: Stage[] = [
    {
        threshold: 0.5,
        classifiers: [{ feature: "center", weight: 1, threshold: 60, polarity: 1 }],
    },
    {
        threshold: 0.5,
        classifiers: [{ feature: "horizontal", weight: 1, threshold: 0, polarity: 1 }],
    },
];

const FEATURES = new Set<FeatureKind>(["vertical", "horizontal", "center"]);

function normalize(input: unknown): Task {
    const task = (input as { image?: unknown; window?: unknown; stride?: unknown; stages?: unknown } | null) ?? {};
    const raw = Array.isArray(task.image) && task.image.length > 0 ? (task.image as unknown[][]) : DEFAULT_IMAGE;
    const cols = Math.max(1, raw[0]?.length ?? 1);
    const image = raw.map((line) =>
        Array.from({ length: cols }, (_, col) => {
            const value = Number(line?.[col] ?? 0);
            return Number.isFinite(value) ? Math.max(0, Math.min(255, Math.round(value))) : 0;
        }),
    );
    const maxWindow = Math.min(image.length, cols);
    let window = Number.isFinite(task.window) ? Math.floor(Number(task.window)) : Math.min(6, maxWindow);
    window = Math.max(2, Math.min(maxWindow, window));
    if (window % 2 !== 0) window -= 1;
    window = Math.max(2, window);
    const stride = Number.isFinite(task.stride) ? Math.max(1, Math.min(window, Math.floor(Number(task.stride)))) : 2;

    const stages: Stage[] = Array.isArray(task.stages)
        ? (task.stages as Array<{ threshold?: unknown; classifiers?: unknown }>)
              .map((stage) => ({
                  threshold: Number.isFinite(stage.threshold) ? Number(stage.threshold) : 0,
                  classifiers: Array.isArray(stage.classifiers)
                      ? (stage.classifiers as Array<{ feature?: unknown; weight?: unknown; threshold?: unknown; polarity?: unknown }>)
                            .filter((classifier) => typeof classifier.feature === "string" && FEATURES.has(classifier.feature as FeatureKind))
                            .map((classifier) => ({
                                feature: classifier.feature as FeatureKind,
                                weight: Number.isFinite(classifier.weight) ? Number(classifier.weight) : 1,
                                threshold: Number.isFinite(classifier.threshold) ? Number(classifier.threshold) : 0,
                                polarity: (classifier.polarity === -1 ? -1 : 1) as 1 | -1,
                            }))
                      : [],
              }))
              .filter((stage) => stage.classifiers.length > 0)
        : DEFAULT_STAGES.map((stage) => ({ threshold: stage.threshold, classifiers: stage.classifiers.map((c) => ({ ...c })) }));
    return {
        image,
        window,
        stride,
        stages: stages.length > 0 ? stages : DEFAULT_STAGES.map((stage) => ({ threshold: stage.threshold, classifiers: stage.classifiers.map((c) => ({ ...c })) })),
    };
}

/** The two regions a Haar feature compares, as predicates over window cells. */
function regions(kind: FeatureKind, r0: number, c0: number, w: number): {
    a: (row: number, col: number) => boolean;
    b: (row: number, col: number) => boolean;
    aRect: [number, number, number, number] | null;
    center: [number, number, number, number] | null;
} {
    const half = w / 2;
    if (kind === "vertical") {
        return {
            a: (row, col) => row >= r0 && row < r0 + w && col >= c0 && col < c0 + half,
            b: (row, col) => row >= r0 && row < r0 + w && col >= c0 + half && col < c0 + w,
            aRect: [r0, c0, r0 + w - 1, c0 + half - 1],
            center: null,
        };
    }
    if (kind === "horizontal") {
        return {
            a: (row, col) => row >= r0 && row < r0 + half && col >= c0 && col < c0 + w,
            b: (row, col) => row >= r0 + half && row < r0 + w && col >= c0 && col < c0 + w,
            aRect: [r0, c0, r0 + half - 1, c0 + w - 1],
            center: null,
        };
    }
    const size = w / 2;
    const offset = Math.floor(w / 4);
    const cr1 = r0 + offset;
    const cc1 = c0 + offset;
    const cr2 = cr1 + size - 1;
    const cc2 = cc1 + size - 1;
    return {
        a: (row, col) => row >= cr1 && row <= cr2 && col >= cc1 && col <= cc2,
        b: (row, col) =>
            row >= r0 && row < r0 + w && col >= c0 && col < c0 + w && !(row >= cr1 && row <= cr2 && col >= cc1 && col <= cc2),
        aRect: [cr1, cc1, cr2, cc2],
        center: [cr1, cc1, cr2, cc2],
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { image, window, stride, stages } = normalize(input);
    const rows = image.length;
    const cols = image[0]?.length ?? 0;

    const integral: number[][] = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
    const at = (row: number, col: number): number =>
        row < 0 || col < 0 || row >= rows || col >= cols ? 0 : (integral[row]?.[col] ?? 0);
    const rectangle = (r1: number, c1: number, r2: number, c2: number): number =>
        at(r2, c2) - at(r1 - 1, c2) - at(r2, c1 - 1) + at(r1 - 1, c1 - 1);

    const windows: Array<[number, number]> = [];
    for (let r0 = 0; r0 + window <= rows; r0 += stride) {
        for (let c0 = 0; c0 + window <= cols; c0 += stride) windows.push([r0, c0]);
    }
    const featuresPerWindow = stages.reduce((sum, stage) => sum + stage.classifiers.length, 0);

    const detections: string[] = [];
    let evaluations = 0;
    let phase: "image" | "integral" = "image";
    let windowAt: [number, number] | null = null;
    let windowState: EntityState = "idle";
    let highlightA: ((row: number, col: number) => boolean) | null = null;
    let highlightB: ((row: number, col: number) => boolean) | null = null;
    let step = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                let state: EntityState = "idle";
                if (windowAt && row >= windowAt[0] && row < windowAt[0] + window && col >= windowAt[1] && col < windowAt[1] + window) {
                    state = windowState;
                    if (highlightA?.(row, col)) state = "highlight";
                    else if (highlightB?.(row, col)) state = "active";
                }
                const value = phase === "integral" ? integral[row]![col]! : image[row]![col]!;
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell",
                    label: String(value),
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, intensity: image[row]![col]!, integral: integral[row]![col]! },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows,
                cols,
                window,
                stride,
                phase,
                windows: windows.map(([r, c]) => `${r},${c}`),
                detections: [...detections],
                evaluations,
                totalFeatures: windows.length * featuresPerWindow,
                saved: windows.length * featuresPerWindow - evaluations,
                ...extra,
            },
        };
    };

    yield frame(`Scan a ${rows}x${cols} image with a ${window}x${window} window every ${stride} pixel(s): ${windows.length} window(s).`, 0, {
        stages: stages.map((stage) => stage.classifiers.length).join(","),
    });

    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            integral[row]![col] =
                image[row]![col]! + at(row - 1, col) + at(row, col - 1) - at(row - 1, col - 1);
        }
    }
    phase = "integral";
    yield frame(`Integral image built: every rectangle is now four lookups.`, 1, {
        integral: integral.map((line) => line.slice()),
    });

    for (const [r0, c0] of windows) {
        phase = "image";
        windowAt = [r0, c0];
        windowState = "comparing";
        highlightA = null;
        highlightB = null;
        yield frame(`Window at (${r0}, ${c0}).`, 2);

        let accepted = true;
        for (let stageIndex = 0; stageIndex < stages.length; stageIndex += 1) {
            const stage = stages[stageIndex]!;
            yield frame(`Stage ${stageIndex}: ${stage.classifiers.length} weak classifier(s), threshold ${stage.threshold}.`, 3, {
                stage: stageIndex,
            });

            let score = 0;
            for (let featureIndex = 0; featureIndex < stage.classifiers.length; featureIndex += 1) {
                const classifier = stage.classifiers[featureIndex]!;
                const region = regions(classifier.feature, r0, c0, window);
                highlightA = region.a;
                highlightB = region.b;

                const total = rectangle(r0, c0, r0 + window - 1, c0 + window - 1);
                let aSum: number;
                let aArea: number;
                let bSum: number;
                let bArea: number;
                if (classifier.feature === "center" && region.center) {
                    const [cr1, cc1, cr2, cc2] = region.center;
                    aSum = rectangle(cr1, cc1, cr2, cc2);
                    aArea = (cr2 - cr1 + 1) * (cc2 - cc1 + 1);
                    bSum = total - aSum;
                    bArea = window * window - aArea;
                } else {
                    const [r1, c1, r2, c2] = region.aRect!;
                    aSum = rectangle(r1, c1, r2, c2);
                    aArea = (r2 - r1 + 1) * (c2 - c1 + 1);
                    const [br1, bc1, br2, bc2] =
                        classifier.feature === "vertical" ? [r0, c0 + window / 2, r0 + window - 1, c0 + window - 1] : [r0 + window / 2, c0, r0 + window - 1, c0 + window - 1];
                    bSum = rectangle(br1, bc1, br2, bc2);
                    bArea = (br2 - br1 + 1) * (bc2 - bc1 + 1);
                }
                const featureValue = aSum / aArea - bSum / bArea;
                evaluations += 1;
                yield frame(
                    `Feature ${classifier.feature}: mean A ${(aSum / aArea).toFixed(2)} - mean B ${(bSum / bArea).toFixed(2)} = ${featureValue.toFixed(2)}.`,
                    4,
                    {
                        windowRC: `${r0},${c0}`,
                        stage: stageIndex,
                        featureIndex,
                        featureKind: classifier.feature,
                        featureValue: Number(featureValue.toFixed(6)),
                    },
                );

                const vote = classifier.polarity * (featureValue - classifier.threshold) > 0 ? 1 : -1;
                score += classifier.weight * vote;
                yield frame(`Vote ${vote} with weight ${classifier.weight}; stage score ${score.toFixed(2)}.`, 5, {
                    windowRC: `${r0},${c0}`,
                    stage: stageIndex,
                    vote,
                    stageScore: Number(score.toFixed(6)),
                });
            }

            if (score < stage.threshold) {
                accepted = false;
                windowState = "error";
                highlightA = null;
                highlightB = null;
                yield frame(`Stage ${stageIndex} score ${score.toFixed(2)} < ${stage.threshold}: reject the window.`, 6, {
                    windowRC: `${r0},${c0}`,
                    rejectedAt: stageIndex,
                });
                break;
            }
        }

        if (accepted) {
            detections.push(`${r0},${c0}`);
            windowState = "sorted";
            highlightA = null;
            highlightB = null;
            yield frame(`All ${stages.length} stage(s) accepted; mark (${r0}, ${c0}) as a detection.`, 7, {
                windowRC: `${r0},${c0}`,
                detection: true,
            });
        }
    }

    windowAt = null;
    yield frame(
        `Done: ${detections.length} detection(s) at {${detections.join("; ")}} with ${evaluations} feature evaluation(s), ${windows.length * featuresPerWindow - evaluations} saved by early rejection.`,
        8,
        { detections: [...detections], evaluations },
    );
}

const module: AlgorithmModule = {
    id: "viola-jones-face-detection",
    name: "Viola-Jones Face Detection",
    category: "computer-vision",
    complexity: { time: "O(W H + windows * features)", space: "O(W H)" },
    defaultInput: { image: DEFAULT_IMAGE, window: 6, stride: 2, stages: DEFAULT_STAGES },
    visualType: "grid",
    run,
    pseudocode: [
        "input: grayscale image, sliding window size, stride, and a cascade of stages",
        "build the integral image so any rectangle sums in four lookups",
        "for every window position",
        "for each stage of the cascade",
        "evaluate every Haar feature of the stage inside the window",
        "combine the weak votes with their AdaBoost weights",
        "if the stage score is below its threshold, reject the window and stop",
        "if all stages accept, mark the window as a detection",
        "done: report detections and the feature evaluations saved by early rejection",
    ],
    education: {
        intuition:
            "A face is not one crisp pattern but a pile of weak clues: the eye region is darker than the cheeks, the nose bridge is brighter than its sides, and so on. Each clue is a rectangle difference that is cheap to evaluate from an integral image. Boosting learns how much to trust each clue, and the cascade arranges them from cheapest and most decisive to most expensive, so the vast majority of non-faces are thrown out after a single stage.",
        invariants: [
            "The integral image at (r, c) is the sum of the rectangle from the origin to (r, c).",
            "Every rectangle sum equals the direct sum of its pixels.",
            "A window is a detection only if every stage's score reaches its threshold.",
            "A rejected window never evaluates features from later stages.",
        ],
        correctness:
            "The integral identity holds by induction over the scan order, so each feature value equals the mean difference of its two regions. A stage score is the weighted sum of the weak votes, which is exactly the boosted decision rule, and the cascade accepts only when every stage accepts. Because a rejected window stops early, the reported detections are exactly the windows that survive the whole cascade, while the saved count is the number of feature evaluations that early exit avoided.",
        complexityRationale:
            "Building the integral image costs one constant-time update per pixel, O(W H). Each evaluated feature costs four lookups plus constant arithmetic, and the number of evaluated features is bounded by windows times features per window. The integral image is the only large structure, O(W H).",
        uses: [
            "Real-time face detection on commodity hardware",
            "Embedded and low-power vision pipelines",
            "The template for boosted cascades in other detection tasks",
        ],
        references: [
            "P. Viola and M. Jones, 'Rapid Object Detection using a Boosted Cascade of Simple Features', CVPR 2001",
            "P. Viola and M. Jones, 'Robust Real-Time Face Detection', International Journal of Computer Vision, 2004",
            "Szeliski, Computer Vision: Algorithms and Applications, Chapter 14",
        ],
        workedExample:
            "An 8x8 image with a bright 4x4 block has four 6x6 windows at stride 2. The center-vs-border feature is about 118 for the window over the block and near zero or below 50 elsewhere, so the first stage keeps only that window. The horizontal feature is about 71 there, so the second stage accepts it, and the cascade reports one detection while skipping the second stage entirely for the three rejected windows.",
    },
};

export default module;
