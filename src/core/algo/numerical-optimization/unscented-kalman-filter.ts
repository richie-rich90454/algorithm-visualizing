/**
 * unscented-kalman-filter.ts - Unscented Kalman Filter
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The unscented Kalman filter estimates the state of a nonlinear system
 * without linearizing it. Instead of a Jacobian it picks a small set of
 * deterministic sigma points that match the mean and covariance, pushes each
 * point through the true process or measurement model, and reconstructs the
 * transformed mean and covariance from the propagated points. For a linear
 * model the reconstruction is exact and the filter reduces to the ordinary
 * Kalman filter. This module runs a one-dimensional system with quadratic
 * process and measurement terms.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps) for a fixed one-dimensional state
 *   Space: O(steps) for the recorded frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Four bars show the mean, the two sigma points, and the measurement.
 *   - The mean is yellow while updating and green once corrected.
 *   - Metadata tracks the covariance, innovation, and Kalman gain.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface UkfInput {
    x0?: number;
    p0?: number;
    q?: number;
    r?: number;
    measurements?: number[];
    processQuad?: number;
    measureQuad?: number;
}

interface Sigma {
    points: number[];
    wm: number[];
    wc: number[];
    spread: number;
}

const ALPHA = 0.5;
const BETA = 2;
const KAPPA = 0;

function makeSigma(x: number, p: number): Sigma {
    const n = 1;
    const lambda = ALPHA * ALPHA * (n + KAPPA) - n;
    const wm0 = lambda / (n + lambda);
    const wc0 = wm0 + (1 - ALPHA * ALPHA + BETA);
    const wi = 1 / (2 * (n + lambda));
    const spread = Math.sqrt(n + lambda) * Math.sqrt(Math.max(p, 0));
    return { points: [x, x + spread, x - spread], wm: [wm0, wi, wi], wc: [wc0, wi, wi], spread };
}

function makeBars(x: number, p: number, z: number, corrected: boolean): VisualEntity[] {
    const sigma = makeSigma(x, p);
    const values: Array<[string, number, EntityState]> = [
        ["mean", x, corrected ? "sorted" : "comparing"],
        ["sigma+", sigma.points[1] ?? x, "idle"],
        ["sigma-", sigma.points[2] ?? x, "idle"],
        ["measurement", z, "highlight"],
    ];
    return values.map(([name, value, state], index) => ({
        id: `bar-${name}`,
        type: "bar",
        label: `${name} ${value.toFixed(4)}`,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, role: name },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as UkfInput | null) ?? {};
    const x0 = typeof task.x0 === "number" && Number.isFinite(task.x0) ? task.x0 : 0;
    const p0 = typeof task.p0 === "number" && task.p0 > 0 ? task.p0 : 1;
    const q = typeof task.q === "number" && task.q >= 0 ? task.q : 0.02;
    const r = typeof task.r === "number" && task.r > 0 ? task.r : 0.2;
    const processQuad = typeof task.processQuad === "number" ? task.processQuad : 0.05;
    const measureQuad = typeof task.measureQuad === "number" ? task.measureQuad : 0.1;
    const measurements =
        Array.isArray(task.measurements) && task.measurements.length > 0
            ? task.measurements.filter(
                  (value): value is number => typeof value === "number" && Number.isFinite(value),
              )
            : [0.5, 1.1, 1.6, 2.4, 3.0];

    const f = (value: number) => value + processQuad * value * value;
    const h = (value: number) => value + measureQuad * value * value;

    let x = x0;
    let p = p0;

    const meta = (stage: string, step: number, extra: Record<string, number> = {}) => ({
        stage,
        step,
        x,
        p,
        ...extra,
    });

    yield {
        stepNumber: 0,
        entities: makeBars(x, p, measurements[0] ?? 0, false),
        edges: [],
        description: `Initial estimate ${x0} with covariance ${p0}, and ${measurements.length} measurement(s).`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta("init", 0),
    };
    const initialSigma = makeSigma(x, p);
    yield {
        stepNumber: 1,
        entities: makeBars(x, p, measurements[0] ?? 0, false),
        edges: [],
        description: `Sigma spread ${initialSigma.spread.toFixed(4)} with mean weights ${initialSigma.wm.map((w) => w.toFixed(2)).join(", ")}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: meta("init", 0, { spread: initialSigma.spread }),
    };

    let step = 2;
    for (let index = 0; index < measurements.length; index += 1) {
        const z = measurements[index] ?? 0;
        yield {
            stepNumber: step,
            entities: makeBars(x, p, z, false),
            edges: [],
            description: `Measurement ${index + 1} arrives with value ${z}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: meta("start", index, { z }),
        };
        step += 1;

        const before = makeSigma(x, p);
        yield {
            stepNumber: step,
            entities: makeBars(x, p, z, false),
            edges: [],
            description: "Build sigma points around the current state and covariance.",
            codeLineNumber: 3,
            layout: "array",
            meta: meta("sigma", index, { z, spread: before.spread }),
        };
        step += 1;

        const propagated = before.points.map(f);
        const predictedX = propagated.reduce(
            (sum, value, i) => sum + value * (before.wm[i] ?? 0),
            0,
        );
        const predictedP =
            propagated.reduce(
                (sum, value, i) => sum + (before.wc[i] ?? 0) * (value - predictedX) ** 2,
                0,
            ) + q;
        yield {
            stepNumber: step,
            entities: makeBars(predictedX, predictedP, z, false),
            edges: [],
            description: `Predicted mean ${predictedX.toFixed(4)} and covariance ${predictedP.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: meta("predict", index, { z, predictedX, predictedP }),
        };
        step += 1;

        const afterPrediction = makeSigma(predictedX, predictedP);
        const pushed = afterPrediction.points.map(h);
        const predictedZ = pushed.reduce(
            (sum, value, i) => sum + value * (afterPrediction.wm[i] ?? 0),
            0,
        );
        yield {
            stepNumber: step,
            entities: makeBars(predictedX, predictedP, z, false),
            edges: [],
            description: `Sigma points pushed through the measurement model give predicted reading ${predictedZ.toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: meta("measure", index, { z, predictedX, predictedP, predictedZ }),
        };
        step += 1;

        const innovation =
            pushed.reduce(
                (sum, value, i) => sum + (afterPrediction.wc[i] ?? 0) * (value - predictedZ) ** 2,
                0,
            ) + r;
        const cross = afterPrediction.points.reduce(
            (sum, value, i) =>
                sum +
                (afterPrediction.wc[i] ?? 0) *
                    (value - predictedX) *
                    ((pushed[i] ?? 0) - predictedZ),
            0,
        );
        yield {
            stepNumber: step,
            entities: makeBars(predictedX, predictedP, z, false),
            edges: [],
            description: `Innovation covariance ${innovation.toFixed(4)} and cross covariance ${cross.toFixed(4)}.`,
            codeLineNumber: 6,
            layout: "array",
            meta: meta("covariance", index, {
                z,
                predictedX,
                predictedP,
                predictedZ,
                innovation,
                cross,
            }),
        };
        step += 1;

        const gain = cross / innovation;
        x = predictedX + gain * (z - predictedZ);
        p = predictedP - gain * gain * innovation;
        yield {
            stepNumber: step,
            entities: makeBars(x, p, z, true),
            edges: [],
            description: `Gain ${gain.toFixed(4)} corrects the estimate to ${x.toFixed(4)} with covariance ${p.toFixed(4)}.`,
            codeLineNumber: 7,
            layout: "array",
            meta: meta("corrected", index, {
                z,
                predictedX,
                predictedP,
                predictedZ,
                innovation,
                cross,
                gain,
            }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(x, p, measurements[measurements.length - 1] ?? 0, true),
        edges: [],
        description: `Done: final estimate ${x.toFixed(4)} with covariance ${p.toFixed(4)}.`,
        codeLineNumber: 8,
        layout: "array",
        meta: { ...meta("done", measurements.length), done: true },
    };
}

/** The unscented Kalman filter module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A nonlinear function bends a cloud of possible states, so tracking only its center is wrong. The unscented transform samples a few points that capture the cloud's center and width, pushes those points through the real function, and reads the new center and width back off the results. It is a deterministic stand-in for Monte Carlo sampling.",
        invariants: [
            "The sigma points reproduce the input mean and covariance exactly.",
            "The predicted covariance stays nonnegative.",
            "Weights sum to one for the mean and to one plus a bias for the covariance.",
        ],
        correctness:
            "For a linear function the weighted mean of the propagated points equals the function of the mean and the weighted spread equals A P A transpose, so the filter is exactly the Kalman filter. For nonlinear functions the sigma points capture the second-order Taylor behavior, which is why the estimate is accurate to second order without any derivative. The correction step is the standard minimum-variance linear update using the cross covariance between state and measurement.",
        complexityRationale:
            "Each step builds three sigma points, applies the models a constant number of times, and updates two scalars, so the work per measurement is constant and the total is O(steps). Storing one frame per phase per measurement gives O(steps) space.",
        uses: [
            "Robot localization and sensor fusion",
            "Attitude estimation from inertial sensors",
            "Tracking in navigation and control systems",
        ],
        references: [
            "Julier and Uhlmann, A New Extension of the Kalman Filter to Nonlinear Systems, 1997",
            "Wan and van der Merwe, The Unscented Kalman Filter for Nonlinear Estimation, 2000",
            "Thrun, Burgard, and Fox, Probabilistic Robotics, Chapter 3",
        ],
        workedExample:
            "Starting at zero with covariance one, a predicted step through f(x) = x widens the covariance to one plus the process noise. With a measurement of one and measurement noise 0.2, the gain is about 0.86, pulling the estimate to about 0.86 and shrinking the covariance to about 0.17.",
    },
    id: "unscented-kalman-filter",
    name: "Unscented Kalman Filter",
    category: "numerical-optimization",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: {
        x0: 0,
        p0: 1,
        q: 0.02,
        r: 0.2,
        processQuad: 0.05,
        measureQuad: 0.1,
        measurements: [0.5, 1.1, 1.6, 2.4, 3.0],
    },
    visualType: "array",
    run,
    pseudocode: [
        "read the initial state, covariance, noise levels, and measurements",
        "choose the spread, mean weights, and covariance weights for the sigma points",
        "for each measurement",
        "build sigma points around the current state and covariance",
        "propagate them through the process model and form the predicted mean and covariance",
        "rebuild sigma points around the prediction and push them through the measurement model",
        "form the innovation covariance and the cross covariance",
        "apply the Kalman gain to correct the mean and covariance",
        "done: report the final estimate and covariance",
    ],
};

export default module;
