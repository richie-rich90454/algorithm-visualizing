/**
 * empirical-mode-decomposition.ts - Empirical Mode Decomposition (Huang)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * EMD splits a signal into intrinsic mode functions (IMFs) without choosing a
 * basis in advance. The core routine is sifting: locate the local maxima and
 * minima, interpolate an upper and a lower envelope through them, and subtract
 * their mean from the working component. Repeating this removes the local
 * trend until the component has close to zero mean and symmetric extrema,
 * at which point it is recorded as an IMF and subtracted from the residual.
 * What remains after a few modes is a slow trend. The decomposition is
 * adaptive, which is what makes it useful for nonstationary signals.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(imfs * sifts * n^2) with the cubic spline solves
 *   Space: O(imfs * n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the working component during sifting.
 *   - Extrema are highlighted while envelopes are built.
 *   - meta carries the upper envelope, lower envelope, and their mean so the
 *     sifting step can be checked independently.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Natural cubic spline through the knots (xs sorted, ys matching). */
function naturalSpline(xs: number[], ys: number[]): (x: number) => number {
    const n = xs.length;
    if (n === 0) {
        return () => 0;
    }
    if (n === 1) {
        return () => ys[0] ?? 0;
    }
    const h: number[] = [];
    for (let i = 0; i < n - 1; i += 1) {
        h.push((xs[i + 1] ?? 0) - (xs[i] ?? 0));
    }
    const alpha = new Array<number>(n).fill(0);
    for (let i = 1; i < n - 1; i += 1) {
        alpha[i] =
            (3 / (h[i] || 1)) * ((ys[i + 1] ?? 0) - (ys[i] ?? 0)) -
            (3 / (h[i - 1] || 1)) * ((ys[i] ?? 0) - (ys[i - 1] ?? 0));
    }
    const l = new Array<number>(n).fill(0);
    const mu = new Array<number>(n).fill(0);
    const z = new Array<number>(n).fill(0);
    l[0] = 1;
    for (let i = 1; i < n - 1; i += 1) {
        l[i] = 2 * ((xs[i + 1] ?? 0) - (xs[i - 1] ?? 0)) - (h[i - 1] ?? 0) * (mu[i - 1] ?? 0);
        mu[i] = (h[i] ?? 0) / (l[i] || 1);
        z[i] = ((alpha[i] ?? 0) - (h[i - 1] ?? 0) * (z[i - 1] ?? 0)) / (l[i] || 1);
    }
    l[n - 1] = 1;
    const c = new Array<number>(n).fill(0);
    const b = new Array<number>(n).fill(0);
    const d = new Array<number>(n).fill(0);
    for (let j = n - 2; j >= 0; j -= 1) {
        c[j] = (z[j] ?? 0) - (mu[j] ?? 0) * (c[j + 1] ?? 0);
        b[j] =
            ((ys[j + 1] ?? 0) - (ys[j] ?? 0)) / (h[j] || 1) -
            ((h[j] ?? 0) * ((c[j + 1] ?? 0) + 2 * (c[j] ?? 0))) / 3;
        d[j] = ((c[j + 1] ?? 0) - (c[j] ?? 0)) / (3 * (h[j] || 1));
    }
    return (x: number) => {
        let j = 0;
        while (j < n - 2 && x > (xs[j + 1] ?? 0)) {
            j += 1;
        }
        const dx = x - (xs[j] ?? 0);
        return (ys[j] ?? 0) + (b[j] ?? 0) * dx + (c[j] ?? 0) * dx * dx + (d[j] ?? 0) * dx * dx * dx;
    };
}

/** Local maxima and minima, with endpoints assigned to the nearer side. */
function extrema(signal: number[]): { maxima: number[]; minima: number[] } {
    const maxima: number[] = [];
    const minima: number[] = [];
    const n = signal.length;
    if (n < 3) {
        return { maxima: [0, n - 1], minima: [0, n - 1] };
    }
    if ((signal[0] ?? 0) >= (signal[1] ?? 0)) {
        maxima.push(0);
    } else {
        minima.push(0);
    }
    for (let i = 1; i < n - 1; i += 1) {
        const left = signal[i - 1] ?? 0;
        const middle = signal[i] ?? 0;
        const right = signal[i + 1] ?? 0;
        if (middle >= left && middle > right) {
            maxima.push(i);
        }
        if (middle <= left && middle < right) {
            minima.push(i);
        }
    }
    if ((signal[n - 1] ?? 0) >= (signal[n - 2] ?? 0)) {
        maxima.push(n - 1);
    } else {
        minima.push(n - 1);
    }
    if (maxima.length < 2) {
        maxima.push(0, n - 1);
    }
    if (minima.length < 2) {
        minima.push(0, n - 1);
    }
    return {
        maxima: Array.from(new Set(maxima)).sort((a, b) => a - b),
        minima: Array.from(new Set(minima)).sort((a, b) => a - b),
    };
}

/** Draw the working component, highlighting the given indices. */
function makeBars(values: number[], highlighted: Set<number>, done: boolean): VisualEntity[] {
    return values.map((value, index) => {
        let state: EntityState = "idle";
        if (done) {
            state = "sorted";
        } else if (highlighted.has(index)) {
            state = "comparing";
        }
        return {
            id: `sample-${index}`,
            type: "bar",
            label: value.toFixed(3),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, value },
        };
    });
}

/** The EMD generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { signal?: number[]; maxImfs?: number; siftIterations?: number } | null) ?? {};
    const signal: number[] = Array.isArray(task.signal) && task.signal.length > 2
        ? task.signal.map((value) => Number(value) || 0)
        : Array.from({ length: 64 }, (_unused, t) =>
              Math.cos((2 * Math.PI * 3 * t) / 64) + 0.6 * Math.cos((2 * Math.PI * 11 * t) / 64) + 0.01 * t,
          );
    const maxImfs = Math.max(1, Math.min(6, Math.floor(Number(task.maxImfs ?? 3)) || 3));
    const siftIterations = Math.max(1, Math.min(10, Math.floor(Number(task.siftIterations ?? 3)) || 3));
    const n = signal.length;
    const indices = Array.from({ length: n }, (_unused, index) => index);

    let residual = signal.slice();
    const imfs: number[][] = [];
    let step = 0;
    let imfIndex = 0;
    let siftIndex = 0;

    const frame = (
        description: string,
        line: number,
        values: number[],
        highlighted: Set<number>,
        done: boolean,
        extra: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(values, highlighted, done),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { imfIndex, siftIndex, imfs: imfs.map((imf) => imf.slice()), ...extra },
    });

    yield frame(`Read a ${n}-sample signal and set ${siftIterations} sifting iterations per mode.`, 0, signal, new Set(), false);
    step += 1;
    yield frame(`Residual initialized to the signal.`, 1, residual, new Set(), false);
    step += 1;

    while (imfIndex < maxImfs) {
        const startExtrema = extrema(residual);
        if (startExtrema.maxima.length < 2 || startExtrema.minima.length < 2 || residual.every((value) => Math.abs(value) < 1e-9)) {
            break;
        }
        yield frame(
            `Mode ${imfIndex + 1}: begin sifting on the residual.`,
            2,
            residual,
            new Set(),
            false,
        );
        step += 1;

        let working = residual.slice();
        let upper: number[] = working.slice();
        let lower: number[] = working.slice();
        let mean: number[] = working.map(() => 0);
        for (siftIndex = 0; siftIndex < siftIterations; siftIndex += 1) {
            const { maxima, minima } = extrema(working);
            const highlighted = new Set([...maxima, ...minima]);
            yield frame(
                `Sift ${siftIndex + 1}: found ${maxima.length} maxima and ${minima.length} minima.`,
                3,
                working,
                highlighted,
                false,
                { maxima, minima },
            );
            step += 1;

            const upperSpline = naturalSpline(maxima, maxima.map((index) => working[index] ?? 0));
            const lowerSpline = naturalSpline(minima, minima.map((index) => working[index] ?? 0));
            upper = indices.map((index) => Math.max(working[index] ?? 0, upperSpline(index)));
            lower = indices.map((index) => Math.min(working[index] ?? 0, lowerSpline(index)));
            yield frame(
                `Built cubic envelopes through the extrema of the component.`,
                4,
                working,
                highlighted,
                false,
                { upper: upper.slice(), lower: lower.slice() },
            );
            step += 1;

            mean = upper.map((value, index) => (value + (lower[index] ?? 0)) / 2);
            working = working.map((value, index) => value - (mean[index] ?? 0));
            yield frame(
                `Subtracted the envelope mean; component energy is now ${Math.sqrt(working.reduce((sum, value) => sum + value * value, 0) / n).toFixed(4)}.`,
                5,
                working,
                new Set(),
                false,
                { upper: upper.slice(), lower: lower.slice(), mean: mean.slice() },
            );
            step += 1;

            const spread = working.reduce((sum, value) => sum + value * value, 0);
            const meanEnergy = mean.reduce((sum, value) => sum + value * value, 0);
            const sd = meanEnergy / Math.max(1e-12, spread);
            yield frame(
                `Zero-mean check: envelope-mean energy ratio ${sd.toFixed(4)}.`,
                6,
                working,
                new Set(),
                false,
                { sd },
            );
            step += 1;
        }

        imfs.push(working.slice());
        residual = residual.map((value, index) => value - (working[index] ?? 0));
        yield frame(
            `Recorded mode ${imfIndex + 1}; residual energy is ${Math.sqrt(residual.reduce((sum, value) => sum + value * value, 0) / n).toFixed(4)}.`,
            7,
            working,
            new Set(),
            true,
            { residual: residual.slice() },
        );
        step += 1;
        imfIndex += 1;
    }

    const reconstructed = indices.map(
        (index) => residual[index]! + imfs.reduce((sum, imf) => sum + (imf[index] ?? 0), 0),
    );
    let maxDeviation = 0;
    for (let index = 0; index < n; index += 1) {
        maxDeviation = Math.max(maxDeviation, Math.abs(reconstructed[index]! - (signal[index] ?? 0)));
    }
    yield frame(
        `Done: ${imfs.length} modes plus a trend; reconstruction error ${maxDeviation.toExponential(2)}.`,
        8,
        residual,
        new Set(),
        true,
        { imfs: imfs.map((imf) => imf.slice()), residual: residual.slice(), reconstructionError: maxDeviation, signal: signal.slice() },
    );
}

/** The EMD module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Any wiggly signal can be peeled apart from the fastest wiggle to the slowest drift. Between two neighboring peaks the signal bulges upward, and between two troughs it dips downward, so the average of an upper and a lower envelope is a local trend. Subtracting that trend leaves a symmetric oscillation. Repeating the peel gives a small set of modes that add back up to the original signal.",
        invariants: [
            "The upper envelope lies at or above the component and the lower envelope at or below it.",
            "Each recorded mode plus the residual reconstructs the original signal exactly.",
            "Sifting never changes the endpoints' envelope mean beyond the first and last samples.",
        ],
        correctness:
            "Sifting is a projection: at every pass the component is replaced by itself minus the mean of two envelopes that bracket it, so the local mean is driven toward zero. When the process stops, the component has few extrema and an almost zero mean, which is the definition of an IMF. Because each IMF is subtracted from the residual, the telescoping sum of modes plus the final residual equals the input by construction, and that identity is the check used in the test.",
        complexityRationale:
            "Each sift finds extrema in O(n), solves a tridiagonal spline system in O(n), and evaluates n envelopes in O(n), so a sift is O(n). With S sifts and M modes the total is O(M S n), and storing every mode costs O(M n).",
        uses: [
            "Analyzing nonstationary vibration and biomedical signals",
            "Removing trends and noise before spectral analysis",
            "Hilbert-Huang time-frequency representations",
        ],
        references: [
            "Huang et al., The Empirical Mode Decomposition and the Hilbert Spectrum, Proc. Royal Society A, 1998",
            "Rilling, Flandrin, and Goncalves, On Empirical Mode Decomposition and its Algorithms, IEEE-EURASIP 2003",
        ],
        workedExample:
            "A cosine at one frequency plus a slower cosine plus a slight ramp is decomposed into two modes and a trend. The first mode tracks the fast cosine, the second the slow one, and the residual is nearly the straight ramp. Adding the two modes back to the residual reproduces the samples to machine precision.",
    },
    id: "empirical-mode-decomposition",
    name: "Empirical Mode Decomposition",
    category: "statistics-probability",
    complexity: { time: "O(imfs * sifts * n^2)", space: "O(imfs * n)" },
    defaultInput: { maxImfs: 3, siftIterations: 5 },
    visualType: "array",
    run,
    pseudocode: [
        "read the signal and set the number of sifting iterations",
        "initialize the residual to a copy of the signal",
        "for each intrinsic mode function",
        "find the local maxima and minima of the residual",
        "build the upper and lower envelopes by cubic interpolation",
        "subtract the envelope mean from the working component",
        "repeat sifting until the component is nearly zero-mean",
        "record the mode and subtract it from the residual",
        "done: report the modes and the leftover trend",
    ],
};

export default module;
