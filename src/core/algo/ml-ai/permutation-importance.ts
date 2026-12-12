/**
 * permutation-importance.ts - Permutation Feature Importance
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A model's accuracy on its own training data says nothing about which inputs
 * it actually relies on. Permutation importance answers that question by
 * breaking one feature at a time: shuffle that column so its values are paired
 * with the wrong labels, then measure how far accuracy falls. A feature the
 * model depends on produces a large drop; a feature it ignores produces almost
 * none. Repeating the shuffle with different seeds averages out the luck of a
 * single permutation. The model here is one-nearest-neighbor scored leave one
 * out, so every measurement is deterministic given the seed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(features * repeats * n^2 * d) for n points of dimension d
 *   Space: O(n * d + features * repeats)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One row per feature.
 *   - Columns hold the feature index, baseline accuracy, last shuffled accuracy,
 *     and the running mean drop.
 *   - The feature being permuted is highlighted; the final frame marks all rows.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ImportanceInput {
    features?: number[][];
    labels?: number[];
    repeats?: number;
    seed?: number;
}

const DEFAULT_FEATURES = [
    [1.0, 0.1, 0.2],
    [1.2, 0.3, 0.1],
    [0.8, 0.2, 0.3],
    [1.1, 0.4, 0.0],
    [0.2, 0.9, 0.8],
    [0.3, 1.0, 0.7],
    [0.1, 0.8, 0.9],
    [0.4, 0.7, 0.6],
    [1.0, 0.8, 0.5],
    [0.2, 0.2, 0.9],
    [1.3, 0.1, 0.4],
    [0.3, 0.6, 0.2],
];
const DEFAULT_LABELS = [1, 1, 1, 1, 0, 0, 0, 0, 1, 0, 1, 0];
const COLUMNS = ["feature", "baseline", "permuted", "meanDrop"] as const;

/** Seeded 32-bit generator so every shuffle is reproducible. */
function mulberry32(seed: number): () => number {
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
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
        const diff = (a[i] ?? 0) - (b[i] ?? 0);
        sum += diff * diff;
    }
    return sum;
}

/** Leave-one-out accuracy of a one-nearest-neighbor classifier. */
function accuracy(features: number[][], labels: number[]): number {
    if (features.length === 0) {
        return 0;
    }
    let correct = 0;
    for (let i = 0; i < features.length; i += 1) {
        let best = -1;
        let bestDistance = Infinity;
        for (let j = 0; j < features.length; j += 1) {
            if (i === j) {
                continue;
            }
            const distance = squaredDistance(features[i] ?? [], features[j] ?? []);
            if (distance < bestDistance) {
                bestDistance = distance;
                best = j;
            }
        }
        if (best >= 0 && labels[best] === labels[i]) {
            correct += 1;
        }
    }
    return correct / features.length;
}

function shuffledColumn(features: number[][], feature: number, seed: number): { rows: number[][]; column: number[] } {
    const rows = features.map((row) => row.slice());
    const column = rows.map((row) => row[feature] ?? 0);
    const random = mulberry32(seed);
    for (let i = column.length - 1; i > 0; i -= 1) {
        const j = Math.floor(random() * (i + 1));
        const a = column[i]!;
        column[i] = column[j]!;
        column[j] = a;
    }
    rows.forEach((row, index) => {
        row[feature] = column[index] ?? 0;
    });
    return { rows, column };
}

function makeCells(baseline: number, lastPermuted: number[], meanDrop: number[], activeRow: number, done: boolean): VisualEntity[] {
    const entities: VisualEntity[] = [];
    meanDrop.forEach((drop, r) => {
        const values = [r, baseline, lastPermuted[r] ?? 0, drop];
        values.forEach((value, c) => {
            let state: EntityState = "idle";
            if (done) {
                state = "sorted";
            } else if (r === activeRow) {
                state = "highlight";
            }
            entities.push({
                id: `cell-${r}-${c}`,
                type: "cell" as const,
                label: `${COLUMNS[c] ?? "value"}=${Number(value).toFixed(4)}`,
                value,
                state,
                x: c,
                y: r,
                width: 0,
                height: 0,
                metadata: { row: r, col: c, role: COLUMNS[c] ?? "value" },
            });
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ImportanceInput | null) ?? {};
    const features = Array.isArray(task.features) && task.features.length > 0 ? task.features.map((row) => row.map(Number)) : DEFAULT_FEATURES;
    const labels = Array.isArray(task.labels) && task.labels.length === features.length ? task.labels.map(Number) : DEFAULT_LABELS.slice(0, features.length);
    const repeats = Math.min(10, Math.max(1, Math.floor(task.repeats ?? 4)));
    const seed = Math.floor(task.seed ?? 20240517);
    const dimensions = features.reduce((max, row) => Math.max(max, row.length), 0);
    const normalized = features.map((row) => Array.from({ length: dimensions }, (_value, index) => Number(row[index] ?? 0)));

    const baseline = accuracy(normalized, labels);
    const lastPermuted = Array.from({ length: dimensions }, () => 0);
    const meanDrop = Array.from({ length: dimensions }, () => 0);
    const totals = Array.from({ length: dimensions }, () => 0);
    let step = 0;

    const emit = (line: number, description: string, activeRow: number, done: boolean, extra: Record<string, number | string | number[] | boolean> = {}): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(baseline, lastPermuted, meanDrop, activeRow, done),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                baseline,
                features: dimensions,
                repeats,
                seed,
                activeFeature: activeRow,
                lastPermuted: lastPermuted.slice(),
                meanDrop: meanDrop.slice(),
                done,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(0, `One-nearest-neighbor baseline accuracy is ${baseline.toFixed(4)}.`, -1, false);

    for (let feature = 0; feature < dimensions; feature += 1) {
        yield emit(1, `Measuring feature ${feature}.`, feature, false, { feature });
        for (let repeat = 0; repeat < repeats; repeat += 1) {
            yield emit(2, `Repeat ${repeat + 1} of ${repeats} for feature ${feature}.`, feature, false, { feature, repeat });
            const { rows, column } = shuffledColumn(normalized, feature, seed + feature * 101 + repeat * 7919);
            yield emit(3, "Shuffled the column with a seeded Fisher-Yates permutation.", feature, false, { feature, repeat, shuffled: column });
            const permuted = accuracy(rows, labels);
            lastPermuted[feature] = permuted;
            yield emit(4, `Shuffled accuracy is ${permuted.toFixed(4)}.`, feature, false, { feature, repeat, permutedAccuracy: permuted });
            const drop = baseline - permuted;
            totals[feature] = (totals[feature] ?? 0) + drop;
            yield emit(5, `Accuracy drop is ${drop.toFixed(4)}.`, feature, false, { feature, repeat, drop });
            meanDrop[feature] = (totals[feature] ?? 0) / (repeat + 1);
            yield emit(6, `Mean drop for feature ${feature} is ${(meanDrop[feature] ?? 0).toFixed(4)}.`, feature, false, { feature, repeat, drop });
        }
    }

    const ranking = meanDrop.map((value, index) => ({ value, index })).sort((a, b) => b.value - a.value);
    yield emit(7, `Done: feature ranking is ${ranking.map((entry) => `${entry.index} (${entry.value.toFixed(4)})`).join(", ")}.`, -1, true, {
        ranking: ranking.map((entry) => entry.index),
    });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "If a model truly uses a feature, scrambling that column should hurt it, because the values no longer line up with the labels they helped predict. Permutation importance turns that intuition into a measurement: record accuracy, shuffle one column, record accuracy again, and keep the difference. Doing this several times with different shuffles separates a real dependence from a lucky or unlucky draw. Features with near-zero average drop can often be removed with little cost.",
        invariants: [
            "Shuffling preserves the multiset of values in a column, so only the pairing with labels changes.",
            "The mean drop for a feature equals the average of its recorded drops.",
            "The baseline accuracy is the same reference for every feature and repeat.",
        ],
        correctness:
            "A permutation of a column leaves its marginal distribution unchanged while breaking its dependence on the label, so the expected accuracy after shuffling is the accuracy of a model that cannot use that feature through its true value. The average drop therefore estimates how much predictive information the model extracts from that feature. With a fixed seed the estimate is reproducible, and averaging over repeats reduces its variance.",
        complexityRationale:
            "Evaluating one-nearest-neighbor accuracy compares every pair of points, costing O(n^2 d). That evaluation is repeated for each feature and each repeat, giving the stated product. The shuffled copies and the per-feature bookkeeping need only O(n d) and O(features) extra space.",
        uses: [
            "Feature selection and sanity checking before deploying a model",
            "Explaining which inputs drive a classifier's predictions",
            "Detecting leakage, where an irrelevant identifier looks predictive",
        ],
        references: [
            "Breiman, Random Forests, Machine Learning 2001",
            "Fisher, Rudin, and Dominici, All Models Are Wrong, but Many Are Useful: Learning a Variable's Importance by Studying an Entire Class of Prediction Models Simultaneously, JMLR 2019",
        ],
        workedExample:
            "On a small data set with one informative coordinate and one random coordinate, the baseline leave-one-out accuracy might be 0.9. Shuffling the informative coordinate pairs each point with unrelated labels and accuracy falls to about 0.5, a drop of 0.4. Shuffling the random coordinate changes almost nothing, so its mean drop stays near zero and it ranks last.",
    },
    id: "permutation-importance",
    name: "Permutation Feature Importance",
    category: "ml-ai",
    complexity: { time: "O(features * repeats * n^2 * d)", space: "O(n * d)" },
    defaultInput: { features: DEFAULT_FEATURES, labels: DEFAULT_LABELS, repeats: 4, seed: 20240517 },
    visualType: "grid",
    run,
    pseudocode: [
        "train the model and record baseline accuracy",
        "for each feature",
        "for each repeat",
        "shuffle the feature column with a seeded permutation",
        "predict every point with the shuffled data",
        "drop = baseline - shuffled accuracy",
        "average the drops over repeats",
        "done: rank features by mean importance",
    ],
};

export default module;
