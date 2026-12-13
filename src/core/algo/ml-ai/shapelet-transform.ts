/**
 * shapelet-transform.ts - Shapelet Transform
 *
 * A shapelet is a short subsequence of one time series that separates the
 * classes well. The transform slides every candidate subsequence along every
 * labeled series, measures the minimum distance from the candidate to each
 * series, and scores the best threshold split by information gain. The best
 * scoring shapelet becomes a new interpretable feature.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Split {
    threshold: number;
    gain: number;
    accuracy: number;
    leftClass: number;
    rightClass: number;
}

/** Minimum Euclidean distance from a shapelet to any window of a series. */
function minDistance(shapelet: number[], series: number[]): number {
    let best = Number.POSITIVE_INFINITY;
    for (let start = 0; start + shapelet.length <= series.length; start += 1) {
        let sum = 0;
        for (let t = 0; t < shapelet.length; t += 1) {
            const diff = (series[start + t] ?? 0) - (shapelet[t] ?? 0);
            sum += diff * diff;
        }
        best = Math.min(best, Math.sqrt(sum));
    }
    return Number.isFinite(best) ? best : 0;
}

/** Binary entropy of a positive and negative count. */
function entropy(positive: number, negative: number): number {
    const total = positive + negative;
    if (total === 0) {
        return 0;
    }
    let h = 0;
    for (const count of [positive, negative]) {
        if (count > 0) {
            const p = count / total;
            h -= p * Math.log2(p);
        }
    }
    return h;
}

/** Best threshold split of the distances, scored by information gain. */
function bestSplit(distances: number[], positive: boolean[]): Split {
    const n = distances.length;
    const totalPositive = positive.filter(Boolean).length;
    const parent = entropy(totalPositive, n - totalPositive);
    const values = [...new Set(distances)].sort((a, b) => a - b);
    let best: Split = { threshold: 0, gain: Number.NEGATIVE_INFINITY, accuracy: 0, leftClass: 1, rightClass: -1 };
    for (let i = 0; i + 1 < values.length; i += 1) {
        const threshold = ((values[i] ?? 0) + (values[i + 1] ?? 0)) / 2;
        let leftPos = 0;
        let leftNeg = 0;
        let rightPos = 0;
        let rightNeg = 0;
        for (let k = 0; k < n; k += 1) {
            const left = (distances[k] ?? 0) < threshold;
            if (left) {
                if (positive[k]) leftPos += 1;
                else leftNeg += 1;
            } else if (positive[k]) {
                rightPos += 1;
            } else {
                rightNeg += 1;
            }
        }
        const leftTotal = leftPos + leftNeg;
        const rightTotal = rightPos + rightNeg;
        const gain =
            parent -
            (leftTotal / n) * entropy(leftPos, leftNeg) -
            (rightTotal / n) * entropy(rightPos, rightNeg);
        const leftClass = leftPos >= leftNeg ? 1 : -1;
        const rightClass = rightPos >= rightNeg ? 1 : -1;
        const correct =
            (leftClass === 1 ? leftPos : leftNeg) + (rightClass === 1 ? rightPos : rightNeg);
        const accuracy = correct / n;
        if (gain > best.gain + 1e-12) {
            best = { threshold, gain, accuracy, leftClass, rightClass };
        }
    }
    return best;
}

/** Build one bar per series showing its distance to the current shapelet. */
function makeBars(
    distances: number[],
    labels: number[],
    threshold: number,
    leftClass: number,
    rightClass: number,
    source: number,
    done: boolean,
): VisualEntity[] {
    return distances.map((distance, index) => {
        const predicted = distance < threshold ? leftClass : rightClass;
        const actual = (labels[index] ?? 0) > 0 ? 1 : -1;
        let state: EntityState = "idle";
        if (done) {
            state = predicted === actual ? "sorted" : "swapped";
        } else if (index === source) {
            state = "pivot";
        } else if (predicted === actual) {
            state = "visited";
        } else {
            state = "comparing";
        }
        return {
            id: `series-${index}`,
            type: "bar",
            label: `y${labels[index] ?? 0}`,
            value: distance,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, label: labels[index] ?? 0, distance: Number(distance.toFixed(6)) },
        };
    });
}

/** The shapelet transform generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as { series?: number[][]; labels?: number[]; length?: number } | null
    ) ?? {};
    const series: number[][] =
        Array.isArray(task.series) && task.series.length > 0
            ? task.series.map((row) => row.map((value) => Number(value)))
            : [
                  [1, 2, 3, 2, 1, 2, 3, 2],
                  [1, 2, 3, 3, 2, 1, 2, 3],
                  [0, 1, 2, 3, 2, 1, 2, 1],
                  [3, 2, 1, 2, 3, 2, 1, 2],
                  [3, 2, 1, 1, 2, 3, 2, 1],
                  [2, 1, 0, 1, 2, 3, 2, 3],
              ];
    const labels: number[] =
        Array.isArray(task.labels) && task.labels.length === series.length
            ? task.labels
            : [1, 1, 1, -1, -1, -1];
    const shortest = Math.min(...series.map((row) => row.length));
    const length = Math.max(1, Math.min(shortest, Math.floor(task.length ?? 3)));
    const positive = labels.map((label) => label > 0);
    const n = series.length;

    let bestGain = Number.NEGATIVE_INFINITY;
    let bestSource = -1;
    let bestStart = -1;
    let bestThreshold = 0;
    let bestAccuracy = 0;
    let candidateIndex = 0;

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(new Array<number>(n).fill(0), labels, 0, 1, -1, -1, false),
        edges: [],
        description: `Searching ${series.length} labeled series for the best shapelet of length ${length}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, length, candidateIndex: 0, bestGain: 0, bestSource: -1, bestStart: -1, bestThreshold: 0, bestAccuracy: 0 },
    };
    step += 1;

    for (let source = 0; source < series.length; source += 1) {
        const row = series[source] ?? [];
        for (let start = 0; start + length <= row.length; start += 1) {
            const shapelet = row.slice(start, start + length);
            const distances = series.map((other) => minDistance(shapelet, other));
            const split = bestSplit(distances, positive);
            const isBest = split.gain > bestGain + 1e-12;
            if (isBest) {
                bestGain = split.gain;
                bestSource = source;
                bestStart = start;
                bestThreshold = split.threshold;
                bestAccuracy = split.accuracy;
            }
            yield {
                stepNumber: step,
                entities: makeBars(distances, labels, split.threshold, split.leftClass, split.rightClass, source, false),
                edges: [],
                description: `Candidate from series ${source} at offset ${start}: distances [${distances.map((d) => d.toFixed(2)).join(", ")}], best gain ${split.gain.toFixed(4)}.`,
                codeLineNumber: 1,
                layout: "array",
                meta: {
                    n,
                    length,
                    candidateIndex,
                    source,
                    start,
                    shapelet: [...shapelet],
                    distances: [...distances],
                    threshold: split.threshold,
                    gain: split.gain,
                    accuracy: split.accuracy,
                    bestGain: Number.isFinite(bestGain) ? bestGain : 0,
                    bestSource,
                    bestStart,
                    bestThreshold,
                    bestAccuracy,
                },
            };
            step += 1;
            if (isBest) {
                yield {
                    stepNumber: step,
                    entities: makeBars(distances, labels, split.threshold, split.leftClass, split.rightClass, source, false),
                    edges: [],
                    description: `New best shapelet: series ${source} offset ${start}, threshold ${split.threshold.toFixed(3)}, gain ${split.gain.toFixed(4)}.`,
                    codeLineNumber: 2,
                    layout: "array",
                    meta: {
                        n,
                        length,
                        candidateIndex,
                        source,
                        start,
                        shapelet: [...shapelet],
                        distances: [...distances],
                        threshold: split.threshold,
                        gain: split.gain,
                        accuracy: split.accuracy,
                        bestGain,
                        bestSource,
                        bestStart,
                        bestThreshold,
                        bestAccuracy,
                    },
                };
                step += 1;
            }
            candidateIndex += 1;
        }
    }

    const chosen = series[bestSource]?.slice(bestStart, bestStart + length) ?? [];
    const chosenDistances = series.map((other) => minDistance(chosen, other));
    const chosenSplit = bestSplit(chosenDistances, positive);
    const reportedGain = Number.isFinite(bestGain) ? bestGain : chosenSplit.gain;
    const reportedThreshold = bestSource >= 0 ? chosenSplit.threshold : bestThreshold;
    yield {
        stepNumber: step,
        entities: makeBars(chosenDistances, labels, reportedThreshold, chosenSplit.leftClass, chosenSplit.rightClass, bestSource, false),
        edges: [],
        description: `Keeping the recorded best: series ${bestSource} offset ${bestStart} with threshold ${reportedThreshold.toFixed(3)}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { n, length, candidateIndex, bestGain: reportedGain, bestSource, bestStart, bestThreshold: reportedThreshold, bestAccuracy, shapelet: [...chosen], distances: [...chosenDistances] },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(chosenDistances, labels, reportedThreshold, chosenSplit.leftClass, chosenSplit.rightClass, bestSource, true),
        edges: [],
        description: `Best shapelet [${chosen.map((v) => v.toFixed(2)).join(", ")}] from series ${bestSource} at offset ${bestStart}: gain ${reportedGain.toFixed(4)}, accuracy ${(bestAccuracy * 100).toFixed(0)} percent.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { n, length, candidateIndex, bestGain: reportedGain, bestSource, bestStart, bestThreshold: reportedThreshold, bestAccuracy, shapelet: [...chosen], distances: [...chosenDistances] },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Some short piece of a time series is often the giveaway for its class: a spike, a dip, a characteristic rise. A shapelet is exactly such a piece. Slide it along every series, record how closely it matches somewhere in each one, and keep the piece whose distances best separate the classes.",
        invariants: [
            "The distance from a shapelet to a series is the minimum over all windows of that series, so it is never larger than any single window distance.",
            "Every threshold considered lies strictly between two observed distances, so no series sits exactly on the boundary.",
            "The recorded best gain only increases as candidates are examined.",
        ],
        correctness:
            "For a fixed shapelet, sorting the series by distance turns every threshold into a binary split. Information gain is the parent entropy minus the weighted child entropies, and evaluating every gap between distinct distances finds the split with the largest gain. Taking the maximum over all candidate subsequences therefore returns the shapelet with the highest discriminative gain among the enumerated set.",
        complexityRationale:
            "With S series of length T, shapelet length L, there are S * T candidates. Each candidate costs O(S * T * L) to compute window distances plus O(S log S) to sort and score splits, so the time is O(S^2 * T^2 * L) and the space is O(S * T) for the distances.",
        uses: [
            "Interpretable time-series classification",
            "Detecting characteristic waveform segments in sensor data",
            "Feature construction for medical and industrial signals",
        ],
        references: [
            "Ye and Keogh, Time Series Shapelets: A New Primitive for Data Mining, 2009",
            "Hills et al., Classification of Time Series by Shapelet Transformation, 2014",
        ],
        workedExample:
            "On a pair of series that rise and a pair that fall, a rising three-point shapelet has a small distance to the rising series and a large distance to the falling ones. The gap between those distances gives a threshold with zero classification error and a high information gain.",
    },
    id: "shapelet-transform",
    name: "Shapelet Transform",
    category: "ml-ai",
    complexity: { time: "O(S^2 * T^2 * L)", space: "O(S * T)" },
    defaultInput: {
        series: [
            [1, 2, 3, 2, 1, 2, 3, 2],
            [1, 2, 3, 3, 2, 1, 2, 3],
            [0, 1, 2, 3, 2, 1, 2, 1],
            [3, 2, 1, 2, 3, 2, 1, 2],
            [3, 2, 1, 1, 2, 3, 2, 1],
            [2, 1, 0, 1, 2, 3, 2, 3],
        ],
        labels: [1, 1, 1, -1, -1, -1],
        length: 3,
    },
    visualType: "array",
    run,
    pseudocode: [
        "collect all candidate subsequences of length L from the labeled series",
        "for each candidate, compute its distance to every series and score threshold splits",
        "if its information gain beats the best so far, record the shapelet and threshold",
        "keep the recorded best as the chosen shapelet",
        "done: report the best shapelet, threshold, and gain",
    ],
};

export default module;
