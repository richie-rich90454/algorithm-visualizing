/**
 * ewma-control-chart.ts - Exponentially Weighted Moving Average Control Chart
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An EWMA chart tracks a process mean with a statistic that blends the newest
 * observation and the previous statistic. Small shifts are detected faster
 * than with a plain run chart because evidence accumulates instead of being
 * judged one point at a time. The control limits widen from zero at the first
 * observation toward their steady-state values, and the first point outside
 * them signals that the process has moved.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n observations
 *   Space: O(n) for the smoothed series and limits
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the smoothed statistic and the upper and lower limits.
 *   - An out-of-control point turns red and stops the chart.
 *   - meta carries the whole smoothed series and the first signal index.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(z: number, ucl: number, lcl: number, out: boolean): VisualEntity[] {
    const values = [z, ucl, lcl];
    const labels = ["z", "UCL", "LCL"];
    return values.map((value, index) => ({
        id: index === 0 ? "bar-z" : index === 1 ? "bar-ucl" : "bar-lcl",
        type: "bar" as const,
        label: `${labels[index]}:${value.toFixed(3)}`,
        value,
        state: (index === 0 ? (out ? "error" : "active") : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value },
    }));
}

/** The EWMA control chart generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (
        input as {
            data?: number[];
            lambda?: number;
            L?: number;
            mu0?: number;
            sigma?: number;
        } | null
    ) ?? {};

    const data = (
        Array.isArray(task.data)
            ? task.data
            : [10.2, 9.8, 10.1, 9.9, 10.3, 10.0, 9.7, 10.2, 10.1, 9.9, 10.4, 10.2, 10.6, 10.9, 11.2, 11.4, 11.1, 11.6, 11.8, 11.5]
    )
        .map((value) => Number(value))
        .filter((value) => Number.isFinite(value));
    const lambda = Math.min(
        0.99,
        Math.max(0.01, Number.isFinite(Number(task.lambda)) ? Number(task.lambda) : 0.2),
    );
    const L = Number.isFinite(Number(task.L)) ? Math.max(0.1, Number(task.L)) : 2.7;
    const mu0 = Number.isFinite(Number(task.mu0)) ? Number(task.mu0) : 10;
    const sigma =
        Number.isFinite(Number(task.sigma)) && Number(task.sigma) > 0 ? Number(task.sigma) : 0.5;

    let z = mu0;
    const zSeries: number[] = [];
    const uclSeries: number[] = [];
    const lclSeries: number[] = [];
    let firstSignal = -1;

    yield {
        stepNumber: 0,
        entities: makeBars(z, mu0, mu0, false),
        edges: [],
        description: `EWMA chart with lambda ${lambda}, ${L} sigma limits, target ${mu0}, process sigma ${sigma}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { phase: "init", lambda, L, mu0, sigma, n: data.length },
    };
    let step = 1;

    for (let t = 1; t <= data.length; t += 1) {
        z = lambda * (data[t - 1] ?? mu0) + (1 - lambda) * z;
        const sigmaZ = sigma * Math.sqrt((lambda / (2 - lambda)) * (1 - (1 - lambda) ** (2 * t)));
        const ucl = mu0 + L * sigmaZ;
        const lcl = mu0 - L * sigmaZ;
        const out = z > ucl || z < lcl;
        zSeries.push(z);
        uclSeries.push(ucl);
        lclSeries.push(lcl);

        yield {
            stepNumber: step,
            entities: makeBars(z, ucl, lcl, out),
            edges: [],
            description: `t=${t}: smoothed value ${z.toFixed(4)} from observation ${(data[t - 1] ?? 0).toFixed(3)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: { phase: "update", t, z, ucl, lcl },
        };
        step += 1;

        if (t === 1) {
            yield {
                stepNumber: step,
                entities: makeBars(z, ucl, lcl, out),
                edges: [],
                description: `First control limits: ${lcl.toFixed(4)} to ${ucl.toFixed(4)} from the time-varying standard deviation ${sigmaZ.toFixed(4)}.`,
                codeLineNumber: 2,
                layout: "array",
                meta: { phase: "limits", t, sigmaZ, ucl, lcl },
            };
            step += 1;
        }

        yield {
            stepNumber: step,
            entities: makeBars(z, ucl, lcl, out),
            edges: [],
            description: out
                ? `t=${t}: the statistic ${z.toFixed(4)} is outside ${lcl.toFixed(4)} to ${ucl.toFixed(4)}.`
                : `t=${t}: the statistic ${z.toFixed(4)} is inside the limits.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { phase: "check", t, z, ucl, lcl, out },
        };
        step += 1;

        if (out) {
            firstSignal = t - 1;
            break;
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(
            zSeries[zSeries.length - 1] ?? mu0,
            uclSeries[uclSeries.length - 1] ?? mu0,
            lclSeries[lclSeries.length - 1] ?? mu0,
            firstSignal >= 0,
        ),
        edges: [],
        description:
            firstSignal >= 0
                ? `Stopped at the first signal at observation ${firstSignal + 1}.`
                : `No signal: the process stayed inside the limits for all ${data.length} observations.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { phase: "stop", firstSignal },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(
            zSeries[zSeries.length - 1] ?? mu0,
            uclSeries[uclSeries.length - 1] ?? mu0,
            lclSeries[lclSeries.length - 1] ?? mu0,
            firstSignal >= 0,
        ),
        edges: [],
        description: `Done: ${zSeries.length} EWMA points, first signal ${firstSignal >= 0 ? firstSignal + 1 : "none"}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            phase: "done",
            lambda,
            L,
            mu0,
            sigma,
            data,
            zSeries,
            uclSeries,
            lclSeries,
            firstSignal,
        },
    };
}

/** The EWMA control chart module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A single noisy measurement is a weak alarm, but several slightly high measurements in a row are strong evidence. The EWMA keeps a running average that gives recent points more weight, so a small persistent shift builds up. Comparing that average with limits that account for how much it has settled tells you when the process has really moved.",
        invariants: [
            "The smoothed statistic is a convex combination of the newest value and the old statistic.",
            "The limits widen with time and approach their steady-state width.",
            "A signal is reported only for a point outside the current limits.",
        ],
        correctness:
            "Unrolling the recursion gives z_t as a weighted sum of past observations with geometric weights. When the process is in control with mean mu0 and variance sigma squared, the variance of z_t is sigma squared times lambda over two minus lambda times one minus (one minus lambda) to the two t, so the stated limits have the correct in-control scale. Under a sustained mean shift the expected statistic moves toward the new mean and eventually crosses the limit, which is why the first crossing is a sensible stopping rule.",
        complexityRationale:
            "Each observation updates one statistic and two limits in constant time, so the chart is O(n) overall. Keeping every smoothed value and limit for replay is O(n) space.",
        uses: [
            "Monitoring manufacturing dimensions and defect rates",
            "Detecting a change in latency or error rate of a service",
            "Tracking patient vitals or financial risk measures over time",
        ],
        references: [
            "Roberts, Control Chart Tests Based on Geometric Moving Averages, 1959",
            "Montgomery, Introduction to Statistical Quality Control, Chapter 9",
        ],
        workedExample:
            "With target 10, sigma 0.5, lambda 0.2, and limits at 2.7 sigma, ten observations near 10 keep the statistic near 10. After the process shifts to about 11.2, the statistic climbs past the upper limit of roughly 10.45 within a few points and the chart stops.",
    },
    id: "ewma-control-chart",
    name: "EWMA Control Chart",
    category: "statistics-probability",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        data: [10.2, 9.8, 10.1, 9.9, 10.3, 10.0, 9.7, 10.2, 10.1, 9.9, 10.4, 10.2, 10.6, 10.9, 11.2, 11.4, 11.1, 11.6, 11.8, 11.5],
        lambda: 0.2,
        L: 2.7,
        mu0: 10,
        sigma: 0.5,
    },
    visualType: "array",
    run,
    pseudocode: [
        "set the smoothed value to the in-control mean",
        "for each observation update the smoothed value with the EWMA recursion",
        "compute the time-varying standard deviation and control limits",
        "flag the observation when the statistic leaves the limits",
        "stop at the first signal or after the last observation",
        "done: report the smoothed series and the first signal",
    ],
};

export default module;
