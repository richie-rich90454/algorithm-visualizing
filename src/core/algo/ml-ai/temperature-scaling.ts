/**
 * temperature-scaling.ts - Post-Hoc Probability Calibration
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A trained classifier is often overconfident: its softmax probabilities are
 * pushed toward zero and one even when it is wrong. Temperature scaling keeps
 * the predicted class fixed and divides every logit by a single scalar T before
 * the softmax. A grid of temperatures is scored by the negative log-likelihood
 * of the true labels, the best one is kept, and the expected calibration error
 * is reported before and after. Because T is shared by all classes, the argmax
 * never changes; only the confidence does.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(candidates * n * c) for n examples and c classes
 *   Space: O(n * c) for the logits plus O(bins) for the reliability table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each bar is one confidence bin; its height is the gap between average
 *     confidence and observed accuracy inside that bin.
 *   - The bin with the largest gap is highlighted while a temperature is
 *     scored, and every bin turns green once the best temperature is applied.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface TemperatureInput {
    logits?: number[][];
    labels?: number[];
    temperatures?: number[];
}

interface Bin {
    lower: number;
    count: number;
    confidence: number;
    accuracy: number;
    gap: number;
}

const BIN_COUNT = 5;

/** Numerically stable softmax after dividing the logits by a temperature. */
export function softmaxAt(logits: number[], temperature: number): number[] {
    const scaled = logits.map((value) => value / temperature);
    const max = scaled.length > 0 ? Math.max(...scaled) : 0;
    const exps = scaled.map((value) => Math.exp(value - max));
    const sum = exps.reduce((total, value) => total + value, 0) || 1;
    return exps.map((value) => value / sum);
}

/** Mean negative log-likelihood of the true labels at one temperature. */
export function negativeLogLikelihood(
    logits: number[][],
    labels: number[],
    temperature: number,
): number {
    let total = 0;
    logits.forEach((row, index) => {
        const probabilities = softmaxAt(row, temperature);
        const label = labels[index] ?? 0;
        const probability = probabilities[label] ?? 1e-12;
        total -= Math.log(Math.max(probability, 1e-12));
    });
    return logits.length > 0 ? total / logits.length : 0;
}

/** Reliability table and expected calibration error at one temperature. */
export function calibrationAt(
    logits: number[][],
    labels: number[],
    temperature: number,
): { bins: Bin[]; ece: number } {
    const counts = new Array<number>(BIN_COUNT).fill(0);
    const confidenceSum = new Array<number>(BIN_COUNT).fill(0);
    const correctSum = new Array<number>(BIN_COUNT).fill(0);
    logits.forEach((row, index) => {
        const probabilities = softmaxAt(row, temperature);
        let predicted = 0;
        probabilities.forEach((value, cls) => {
            if (value > (probabilities[predicted] ?? 0)) {
                predicted = cls;
            }
        });
        const confidence = probabilities[predicted] ?? 0;
        const bin = Math.min(BIN_COUNT - 1, Math.floor(confidence * BIN_COUNT));
        counts[bin] = (counts[bin] ?? 0) + 1;
        confidenceSum[bin] = (confidenceSum[bin] ?? 0) + confidence;
        correctSum[bin] = (correctSum[bin] ?? 0) + (predicted === (labels[index] ?? 0) ? 1 : 0);
    });
    const total = logits.length || 1;
    let ece = 0;
    const bins = counts.map((count, index) => {
        const confidence = count > 0 ? (confidenceSum[index] ?? 0) / count : 0;
        const accuracy = count > 0 ? (correctSum[index] ?? 0) / count : 0;
        const gap = Math.abs(accuracy - confidence);
        ece += (count / total) * gap;
        return {
            lower: index / BIN_COUNT,
            count,
            confidence,
            accuracy,
            gap,
        };
    });
    return { bins, ece };
}

/** One bar per confidence bin, with the widest gap highlighted. */
function makeBars(bins: Bin[], final: boolean): VisualEntity[] {
    let widest = 0;
    bins.forEach((bin, index) => {
        if (bin.gap > (bins[widest]?.gap ?? 0)) {
            widest = index;
        }
    });
    return bins.map((bin, index) => {
        const state: EntityState =
            bin.count === 0
                ? "idle"
                : final
                  ? "sorted"
                  : index === widest
                    ? "comparing"
                    : "visited";
        return {
            id: `bin-${index}`,
            type: "bar" as const,
            label: bin.gap.toFixed(3),
            value: bin.gap,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: {
                bin: index,
                lower: bin.lower,
                count: bin.count,
                confidence: bin.confidence,
                accuracy: bin.accuracy,
            },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TemperatureInput | null) ?? {};
    const logits =
        Array.isArray(task.logits) && task.logits.length > 0
            ? task.logits.map((row) => row.slice())
            : [
                  [3.0, 1.0, 0.2],
                  [2.6, 0.8, 0.1],
                  [0.3, 2.9, 0.4],
                  [0.1, 2.7, 0.5],
                  [0.2, 0.4, 3.1],
                  [2.8, 0.3, 0.2],
              ];
    const classes = Math.max(1, ...logits.map((row) => row.length));
    const labels =
        Array.isArray(task.labels) && task.labels.length === logits.length
            ? task.labels.map((value) => Math.max(0, Math.min(classes - 1, Math.floor(value))))
            : [0, 0, 1, 1, 2, 1];
    const grid =
        Array.isArray(task.temperatures) && task.temperatures.length > 0
            ? task.temperatures.filter((value) => Number.isFinite(value) && value > 0).slice(0, 200)
            : Array.from({ length: 26 }, (_value, index) => Number((0.5 + index * 0.1).toFixed(2)));
    const temperatures = grid.length > 0 ? grid : [1];

    const baseline = calibrationAt(logits, labels, 1);
    const baselineNll = negativeLogLikelihood(logits, labels, 1);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(baseline.bins, false),
        edges: [],
        description: `Start at temperature 1: negative log-likelihood ${baselineNll.toFixed(4)}, calibration error ${baseline.ece.toFixed(4)}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: {
            temperature: 1,
            nll: baselineNll,
            ece: baseline.ece,
            bins: baseline.bins.map((bin) => [bin.lower, bin.count, bin.confidence, bin.accuracy]),
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(baseline.bins, false),
        edges: [],
        description: `Reliability table built from ${logits.length} examples in ${BIN_COUNT} confidence bins.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { temperature: 1, nll: baselineNll, ece: baseline.ece },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(baseline.bins, false),
        edges: [],
        description: `Sweep ${temperatures.length} temperatures from ${temperatures[0]} to ${temperatures[temperatures.length - 1]}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: {
            temperature: 1,
            nll: baselineNll,
            ece: baseline.ece,
            candidates: temperatures.length,
        },
    };
    step += 1;

    let bestTemperature = 1;
    let bestNll = baselineNll;
    let bestCalibration = baseline;
    for (const temperature of temperatures) {
        const nll = negativeLogLikelihood(logits, labels, temperature);
        const calibration = calibrationAt(logits, labels, temperature);
        yield {
            stepNumber: step,
            entities: makeBars(calibration.bins, false),
            edges: [],
            description: `T = ${temperature.toFixed(2)}: negative log-likelihood ${nll.toFixed(4)}, calibration error ${calibration.ece.toFixed(4)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { temperature, nll, ece: calibration.ece, bestTemperature, bestNll },
        };
        step += 1;
        if (nll < bestNll) {
            bestTemperature = temperature;
            bestNll = nll;
            bestCalibration = calibration;
            yield {
                stepNumber: step,
                entities: makeBars(calibration.bins, false),
                edges: [],
                description: `New best temperature ${temperature.toFixed(2)} lowers the negative log-likelihood to ${nll.toFixed(4)}.`,
                codeLineNumber: 4,
                layout: "array",
                meta: { temperature, nll, ece: calibration.ece, bestTemperature, bestNll },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(bestCalibration.bins, true),
        edges: [],
        description: `Apply T = ${bestTemperature.toFixed(2)}: calibration error ${bestCalibration.ece.toFixed(4)} (was ${baseline.ece.toFixed(4)}).`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            temperature: bestTemperature,
            nll: bestNll,
            ece: bestCalibration.ece,
            bins: bestCalibration.bins.map((bin) => [
                bin.lower,
                bin.count,
                bin.confidence,
                bin.accuracy,
            ]),
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(bestCalibration.bins, true),
        edges: [],
        description: `Done: best temperature ${bestTemperature.toFixed(2)}, negative log-likelihood ${bestNll.toFixed(4)}, expected calibration error ${bestCalibration.ece.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: {
            temperature: bestTemperature,
            nll: bestNll,
            ece: bestCalibration.ece,
            baselineNll,
            baselineEce: baseline.ece,
            converged: true,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A classifier can rank classes correctly and still report probabilities that are too extreme. Temperature scaling fixes that with one knob: dividing all logits by a number larger than one flattens the softmax, while a number smaller than one sharpens it. Since the same divisor applies to every class, the winning class is unchanged; only the confidence attached to it moves.",
        invariants: [
            "The predicted class is the argmax of the logits and does not depend on the temperature.",
            "As the temperature grows without bound, every class probability approaches one over the number of classes.",
            "At temperature one the probabilities are exactly the original softmax outputs.",
        ],
        correctness:
            "Softmax is invariant to adding a constant to all logits, and dividing by a positive temperature is a monotone rescaling that preserves their order, so the argmax is fixed. The grid search evaluates the true negative log-likelihood at every candidate and keeps the smallest, so the reported temperature is optimal over the searched grid. The calibration error is a weighted average of the absolute gap between confidence and accuracy in each bin, which is zero exactly when the binned probabilities match observed frequencies.",
        complexityRationale:
            "Each candidate temperature costs one pass over the n examples with c classes for the softmax, so the sweep is O(candidates * n * c). Storing the logits is O(n * c) and the reliability table is O(bins).",
        uses: [
            "Calibrating neural network confidences before deployment",
            "Downstream decisions that threshold predicted probabilities",
            "Medical and risk models where a confidence of 0.9 should mean 90 percent",
        ],
        references: [
            "Guo, Pleiss, Sun, and Weinberger, On Calibration of Modern Neural Networks, ICML 2017",
            "Platt, Probabilistic Outputs for Support Vector Machines, 1999",
            "Murphy, Probabilistic Machine Learning: Advanced Topics, Chapter on calibration",
        ],
        workedExample:
            "A three-class model outputs logits (3.0, 1.0, 0.2) and the true class is the second one. At temperature one the probability of the truth is small and the loss is large. At temperature two the logits become (1.5, 0.5, 0.1), the probabilities are much softer, and the loss of the true class drops. The argmax stays on the first class, so only the confidence changed.",
    },
    id: "temperature-scaling",
    name: "Temperature Scaling",
    category: "ml-ai",
    complexity: { time: "O(candidates * n * c)", space: "O(n * c)" },
    defaultInput: {
        logits: [
            [3.0, 1.0, 0.2],
            [2.6, 0.8, 0.1],
            [0.3, 2.9, 0.4],
            [0.1, 2.7, 0.5],
            [0.2, 0.4, 3.1],
            [2.8, 0.3, 0.2],
        ],
        labels: [0, 0, 1, 1, 2, 1],
    },
    visualType: "array",
    run,
    pseudocode: [
        "given validation logits and true labels, start with temperature one",
        "build the confidence bins from the current probabilities",
        "for each candidate temperature in the search grid",
        "divide the logits by the temperature, apply softmax, and compute the negative log-likelihood",
        "keep the temperature with the smallest negative log-likelihood",
        "recompute the bins and the expected calibration error at the best temperature",
        "done: report the best temperature and the calibrated error",
    ],
};

export default module;
