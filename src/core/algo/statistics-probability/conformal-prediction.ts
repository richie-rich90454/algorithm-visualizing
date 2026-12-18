/**
 * conformal-prediction.ts - Split Conformal Prediction Intervals
 *
 * Split conformal prediction turns any point predictor into one with a
 * distribution-free coverage guarantee. The data are split into a proper set
 * used to fit the model and a calibration set used to measure how wrong the
 * model is. The nonconformity scores (absolute residuals) on the calibration
 * set give an empirical quantile, and each test prediction is widened by that
 * quantile. Under exchangeability the resulting interval contains the next
 * response with probability at least 1 - alpha, no matter the model or the
 * distribution of the data.
 *
 * Time:  O(n log n) dominated by sorting the calibration scores
 * Space: O(n) for the scores and interval endpoints
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ConformalInput {
    x?: number[];
    y?: number[];
    testX?: number[];
    alpha?: number;
    calibrationFraction?: number;
}

function mean(values: number[]): number {
    return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

function trainNodes(x: number[], y: number[], calibrationStart: number): VisualEntity[] {
    return x.map((xi, index) => ({
        id: `train-${index}`,
        type: "node" as const,
        label: `(${xi.toFixed(1)}, ${(y[index] ?? 0).toFixed(1)})`,
        value: [xi, y[index] ?? 0],
        state: (index >= calibrationStart ? "comparing" : "idle") as EntityState,
        x: xi,
        y: y[index] ?? 0,
        width: 0,
        height: 0,
        metadata: { index, kind: index >= calibrationStart ? "calibration" : "proper" },
    }));
}

function predictionNodes(testX: number[], predictions: number[]): VisualEntity[] {
    return testX.map((tx, index) => ({
        id: `pred-${index}`,
        type: "node" as const,
        label: `yhat ${(predictions[index] ?? 0).toFixed(2)}`,
        value: [tx, predictions[index] ?? 0],
        state: "sorted" as EntityState,
        x: tx,
        y: predictions[index] ?? 0,
        width: 0,
        height: 0,
        metadata: { index, kind: "prediction" },
    }));
}

function intervalNodes(
    revealed: number,
    testX: number[],
    lower: number[],
    upper: number[],
): VisualEntity[] {
    const nodes: VisualEntity[] = [];
    for (let i = 0; i < revealed; i += 1) {
        const x = testX[i] ?? 0;
        nodes.push({
            id: `low-${i}`,
            type: "node" as const,
            label: `lo ${(lower[i] ?? 0).toFixed(2)}`,
            value: [x, lower[i] ?? 0],
            state: "highlight" as EntityState,
            x,
            y: lower[i] ?? 0,
            width: 0,
            height: 0,
            metadata: { index: i, bound: "low" },
        });
        nodes.push({
            id: `high-${i}`,
            type: "node" as const,
            label: `hi ${(upper[i] ?? 0).toFixed(2)}`,
            value: [x, upper[i] ?? 0],
            state: "highlight" as EntityState,
            x,
            y: upper[i] ?? 0,
            width: 0,
            height: 0,
            metadata: { index: i, bound: "high" },
        });
    }
    return nodes;
}

function intervalEdges(revealed: number, lower: number[], upper: number[]): VisualFrame["edges"] {
    return Array.from({ length: revealed }, (_unused, i) => ({
        id: `interval-${i}`,
        sourceId: `low-${i}`,
        targetId: `high-${i}`,
        label: ((upper[i] ?? 0) - (lower[i] ?? 0)).toFixed(2),
        state: "path" as EntityState,
        directed: false,
    }));
}

function scoreBars(scores: number[], chosen: number): VisualEntity[] {
    const scale = Math.max(1e-9, ...scores);
    return scores.map((score, index) => ({
        id: `score-${index}`,
        type: "bar" as const,
        label: score.toFixed(3),
        value: score,
        state: (index === chosen ? "pivot" : "idle") as EntityState,
        x: index * 9,
        y: 0,
        width: 7,
        height: Math.max(2, (score / scale) * 48),
        metadata: { index, chosen: index === chosen },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ConformalInput | null) ?? {};
    const x =
        Array.isArray(task.x) && task.x.length >= 6
            ? task.x.slice(0, 500).map(Number)
            : Array.from({ length: 20 }, (_unused, i) => i);
    const y =
        Array.isArray(task.y) && task.y.length >= 6
            ? task.y.slice(0, 500).map(Number)
            : [
                  1.2, 1.8, 2.7, 3.4, 4.1, 4.9, 5.7, 6.3, 7.2, 8.1, 8.8, 9.9, 10.4, 11.3, 12.1,
                  12.8, 13.9, 14.4, 15.3, 16.1,
              ];
    const n = Math.min(x.length, y.length);
    const testX =
        Array.isArray(task.testX) && task.testX.length > 0
            ? task.testX.slice(0, 100).map(Number)
            : [5.5, 10.5, 19.5];
    const alpha = Math.min(0.5, Math.max(0.01, Number(task.alpha ?? 0.2) || 0.2));
    const fraction = Math.min(0.8, Math.max(0.2, Number(task.calibrationFraction ?? 0.5) || 0.5));

    const xs = x.slice(0, n);
    const ys = y.slice(0, n);
    const calibrationCount = Math.min(n - 3, Math.max(2, Math.round(n * fraction)));
    const properCount = n - calibrationCount;
    const calibrationStart = properCount;

    const px = xs.slice(0, properCount);
    const py = ys.slice(0, properCount);
    const xbar = mean(px);
    const ybar = mean(py);
    let sxy = 0;
    let sxx = 0;
    for (let i = 0; i < properCount; i += 1) {
        const dx = (px[i] ?? 0) - xbar;
        sxy += dx * ((py[i] ?? 0) - ybar);
        sxx += dx * dx;
    }
    const slope = sxx === 0 ? 0 : sxy / sxx;
    const intercept = ybar - slope * xbar;

    const predict = (value: number): number => slope * value + intercept;

    const scores = xs
        .slice(calibrationStart)
        .map((xi, i) => Math.abs((ys[calibrationStart + i] ?? 0) - predict(xi)));
    const sorted = [...scores].sort((a, b) => a - b);
    const k = Math.min(
        calibrationCount,
        Math.max(1, Math.ceil((calibrationCount + 1) * (1 - alpha))),
    );
    const q = sorted[k - 1] ?? 0;

    const predictions = testX.map(predict);
    const lower = predictions.map((value) => value - q);
    const upper = predictions.map((value) => value + q);
    const coverage =
        calibrationCount === 0 ? 0 : scores.filter((score) => score <= q).length / calibrationCount;

    const base = {
        n,
        properCount,
        calibrationCount,
        alpha,
        slope,
        intercept,
        k,
        q,
        x: xs.slice(),
        y: ys.slice(),
        testX: testX.slice(),
        predictions: predictions.slice(),
        lower: lower.slice(),
        upper: upper.slice(),
        scores: scores.slice(),
        sortedScores: sorted.slice(),
        coverage,
    };

    yield {
        stepNumber: 0,
        entities: trainNodes(xs, ys, calibrationStart),
        edges: [],
        description: `Read ${n} training points, ${testX.length} test location(s), and miscoverage level alpha = ${alpha}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { ...base, phase: "read", revealed: 0 },
    };

    yield {
        stepNumber: 1,
        entities: trainNodes(xs, ys, calibrationStart),
        edges: [],
        description: `Split ${n} points into ${properCount} to fit and ${calibrationCount} to calibrate at level ${(1 - alpha).toFixed(2)}.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { ...base, phase: "split", revealed: 0 },
    };

    yield {
        stepNumber: 2,
        entities: [...trainNodes(xs, ys, calibrationStart), ...predictionNodes(testX, predictions)],
        edges: [],
        description: `Fit y = ${slope.toFixed(3)} x + ${intercept.toFixed(3)} on the proper set and predict ${testX.length} test location(s).`,
        codeLineNumber: 2,
        layout: "point",
        meta: { ...base, phase: "fit", revealed: 0 },
    };

    yield {
        stepNumber: 3,
        entities: scoreBars(scores, -1),
        edges: [],
        description: `Absolute residuals on the calibration set: [${scores.map((score) => score.toFixed(3)).join(", ")}].`,
        codeLineNumber: 3,
        layout: "array",
        meta: { ...base, phase: "scores", revealed: 0 },
    };

    yield {
        stepNumber: 4,
        entities: scoreBars(sorted, k - 1),
        edges: [],
        description: `Sort the ${calibrationCount} calibration residuals; k = ceil((${calibrationCount} + 1) * ${(1 - alpha).toFixed(2)}) = ${k} gives the conformal quantile ${q.toFixed(3)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { ...base, phase: "quantile", revealed: 0 },
    };

    let step = 5;
    for (let i = 0; i < testX.length; i += 1) {
        const done = i === testX.length - 1;
        yield {
            stepNumber: step,
            entities: [
                ...trainNodes(xs, ys, calibrationStart),
                ...predictionNodes(testX, predictions),
                ...intervalNodes(i + 1, testX, lower, upper),
            ],
            edges: intervalEdges(i + 1, lower, upper),
            description: `Test ${i + 1} at x = ${(testX[i] ?? 0).toFixed(2)}: prediction ${(predictions[i] ?? 0).toFixed(3)} in [${(lower[i] ?? 0).toFixed(3)}, ${(upper[i] ?? 0).toFixed(3)}].${done ? ` Calibration coverage ${(coverage * 100).toFixed(0)}%.` : ""}`,
            codeLineNumber: 5,
            layout: "point",
            meta: { ...base, phase: "interval", revealed: i + 1, done },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: [
            ...predictionNodes(testX, predictions),
            ...intervalNodes(testX.length, testX, lower, upper),
        ],
        edges: intervalEdges(testX.length, lower, upper),
        description: `Done: all ${testX.length} intervals share half-width q = ${q.toFixed(3)} at level ${(1 - alpha).toFixed(2)}.`,
        codeLineNumber: 6,
        layout: "point",
        meta: { ...base, phase: "done", revealed: testX.length, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "No model is perfect, so measure its mistakes on data it did not see during fitting. Keep a calibration set aside, record how far each prediction there was from the truth, and then for a new point widen the prediction by the size of the typical mistake. Because the calibration errors and the new error are exchangeable, the widened interval traps the true answer with a probability you choose in advance, whatever model produced the center.",
        invariants: [
            "The interval is always centered on the model prediction and has the same half-width q for every test point.",
            "The calibration scores are absolute residuals on data never used to fit the model.",
            "k = ceil((n_cal + 1)(1 - alpha)) never exceeds the calibration count, so q is always a real score.",
            "A larger alpha can only shrink or keep q, never increase it.",
        ],
        correctness:
            "Exchangeability of the calibration scores and the test score means all n_cal + 1 scores are equally likely to be the largest. The chosen rank k guarantees the test score is at most q with probability at least k / (n_cal + 1) >= 1 - alpha. This bound is marginal and distribution-free: it needs no assumption about the model or the noise. The test recomputes the least squares fit and the conformal quantile independently and checks the interval endpoints.",
        complexityRationale:
            "Fitting the line is O(n), scoring the calibration set is O(n), and sorting the scores is O(n log n) which dominates. Each test point costs O(1) to widen. The scores and the endpoints for all test points take O(n) space.",
        uses: [
            "Uncertainty quantification around any black-box regressor or classifier",
            "Medical and financial predictions that need a coverage guarantee",
            "Anomaly flagging where an interval rather than a single value is actionable",
        ],
        references: [
            "Vovk, Gammerman and Shafer, Algorithmic Learning in a Random World, Springer, 2005",
            "Papadopoulos et al., Inductive Confidence Machines for Regression, ECML, 2002",
            "Angelopoulos and Bates, A Gentle Introduction to Conformal Prediction, 2021",
        ],
        workedExample:
            "With twenty points split evenly, the line is fit on ten and the ten calibration residuals might sort to a ninth value of 0.62. At alpha = 0.2 the rank is k = 9, so every test prediction gets a 0.62 band. A test point predicted at 5.0 therefore reports [4.38, 5.62], and across many exchangeable points about eighty percent of those bands contain the truth.",
    },
    id: "conformal-prediction",
    name: "Split Conformal Prediction",
    category: "statistics-probability",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: {
        x: Array.from({ length: 20 }, (_unused, i) => i),
        y: [
            1.2, 1.8, 2.7, 3.4, 4.1, 4.9, 5.7, 6.3, 7.2, 8.1, 8.8, 9.9, 10.4, 11.3, 12.1, 12.8,
            13.9, 14.4, 15.3, 16.1,
        ],
        testX: [5.5, 10.5, 19.5],
        alpha: 0.2,
        calibrationFraction: 0.5,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the training points, test locations and miscoverage level alpha",
        "split into a proper training set and a calibration set",
        "fit least squares on the proper set",
        "compute absolute residuals on the calibration set",
        "sort the scores and take k = ceil((n_cal + 1)(1 - alpha))",
        "for each test point set the interval to prediction plus or minus that score",
        "done: report the intervals and their common width",
    ],
};

export default module;
