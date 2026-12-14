/**
 * fourier-neural-operator.ts - Fourier Neural Operator
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Fourier Neural Operator learns a mapping between functions. It lifts the
 * input signal to a feature vector, transforms it with the discrete Fourier
 * transform, multiplies the lowest frequency modes by learned weights, throws
 * the high frequencies away, and inverts the transform. A residual connection
 * and a projection produce the output. Because the mixing happens in frequency
 * space, one set of mode weights acts globally over the whole domain.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2 + n * k) for n samples and k kept modes
 *   Space: O(n) for the signal and the spectrum
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each sample of the signal is drawn as a bar.
 *   - The spectrum, the kept modes, and the reconstruction appear in meta.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface Input {
    signal?: number[];
}

const FALLBACK = [1, 0, -1, 0, 2, 1, 0, -1];
const MODE_WEIGHTS = [1, 0.6, 0.3, 0.1];

function makeBars(values: number[], active: number, done: boolean): VisualEntity[] {
    return values.map((value, index) => ({
        id: `sig-${index}`,
        type: "bar" as const,
        label: value.toFixed(3),
        value,
        state: done ? "sorted" : index === active ? "comparing" : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const raw = Array.isArray(task.signal)
        ? task.signal.map((value) => Number(value)).filter((value) => Number.isFinite(value))
        : [];
    const signal = raw.length >= 4 ? raw : FALLBACK;
    const n = signal.length;
    const kept = Math.min(MODE_WEIGHTS.length, Math.max(1, Math.floor(n / 2)));
    const re = new Array<number>(n).fill(0);
    const im = new Array<number>(n).fill(0);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(signal, -1, false),
        edges: [],
        description: `Lift the ${n}-sample signal into a feature vector and prepare the spectrum.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, kept, signal },
    };
    step += 1;

    for (let f = 0; f < n; f += 1) {
        let real = 0;
        let imag = 0;
        for (let t = 0; t < n; t += 1) {
            const angle = (2 * Math.PI * f * t) / n;
            real += (signal[t] ?? 0) * Math.cos(angle);
            imag -= (signal[t] ?? 0) * Math.sin(angle);
        }
        re[f] = real;
        im[f] = imag;
        yield {
            stepNumber: step,
            entities: makeBars(signal, f % n, false),
            edges: [],
            description: `Frequency ${f}: real ${real.toFixed(3)}, imaginary ${imag.toFixed(3)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: {
                frequency: f,
                real,
                imaginary: imag,
                magnitudes: re.map((r, i) => Math.hypot(r, im[i] ?? 0)),
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(signal, -1, false),
        edges: [],
        description: `Keep the lowest ${kept} modes and discard the rest.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { kept, magnitudes: re.map((r, i) => Math.hypot(r, im[i] ?? 0)) },
    };
    step += 1;

    for (let f = 0; f < kept; f += 1) {
        re[f] = (re[f] ?? 0) * (MODE_WEIGHTS[f] ?? 0);
        im[f] = (im[f] ?? 0) * (MODE_WEIGHTS[f] ?? 0);
    }
    yield {
        stepNumber: step,
        entities: makeBars(signal, -1, false),
        edges: [],
        description: `Multiply each kept mode by its learned weight ${MODE_WEIGHTS.slice(0, kept).join(", ")}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { weights: MODE_WEIGHTS.slice(0, kept), real: [...re], imaginary: [...im] },
    };
    step += 1;

    for (let f = kept; f < n; f += 1) {
        re[f] = 0;
        im[f] = 0;
    }
    yield {
        stepNumber: step,
        entities: makeBars(signal, -1, false),
        edges: [],
        description: `Zero the ${n - kept} discarded high-frequency modes.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { kept, real: [...re], imaginary: [...im] },
    };
    step += 1;

    const filtered = new Array<number>(n).fill(0);
    for (let t = 0; t < n; t += 1) {
        let value = 0;
        for (let f = 0; f < n; f += 1) {
            const angle = (2 * Math.PI * f * t) / n;
            value += (re[f] ?? 0) * Math.cos(angle) - (im[f] ?? 0) * Math.sin(angle);
        }
        filtered[t] = value / n;
    }
    yield {
        stepNumber: step,
        entities: makeBars(filtered, -1, false),
        edges: [],
        description: `Invert the transform to obtain the filtered signal ${filtered.map((v) => v.toFixed(2)).join(", ")}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { filtered },
    };
    step += 1;

    const output = filtered.map((value, index) => 0.5 * (value + (signal[index] ?? 0)) + 0.1);
    yield {
        stepNumber: step,
        entities: makeBars(output, -1, false),
        edges: [],
        description: `Add the residual connection and project: output ${output.map((v) => v.toFixed(2)).join(", ")}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { output },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(output, -1, true),
        edges: [],
        description: `Done: the operator produced a smoothed version of the input signal.`,
        codeLineNumber: 7,
        layout: "array",
        meta: { output, kept, energy: output.reduce((acc, value) => acc + value * value, 0) },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Many physical fields are smooth, so most of their energy sits in a few low frequencies. A Fourier layer therefore does its mixing on those frequencies only: transform, multiply the kept modes by learned weights, transform back. The same weights apply everywhere in the domain, which is why the operator generalizes across resolutions.",
        invariants: [
            "The transform and its inverse are a matched pair, so with unit weights the round trip returns the input.",
            "Only the first k modes can influence the filtered signal.",
            "The residual connection keeps the original signal visible in the output.",
        ],
        correctness:
            "Writing the signal as a sum of complex exponentials, the discrete Fourier transform returns the coefficient of each frequency. Multiplying a coefficient by a weight scales exactly that component, and zeroing the remaining coefficients removes them. Linearity of the inverse transform then guarantees that the reconstructed signal is the sum of the kept, reweighted components. The final projection is an affine map applied sample by sample.",
        complexityRationale:
            "The naive transform evaluates n frequencies against n samples, which is O(n squared); the inverse costs the same. The mode weighting is O(n times k). The signal and spectrum each hold n numbers, so space is O(n).",
        uses: [
            "Learning solution operators of partial differential equations",
            "Surrogate models for fluid flow and weather fields",
            "Resolution-independent function-to-function regression",
        ],
        references: [
            "Li et al., Fourier Neural Operator for Parametric Partial Differential Equations, ICLR, 2021",
            "Kovachki et al., Neural Operator: Learning Maps Between Function Spaces, JMLR, 2023",
        ],
        workedExample:
            "For the signal 1, 0, -1, 0 the transform has a strong component at frequency 1. Keeping that mode with weight 0.6 and inverting gives a smaller sinusoid, which the residual connection blends back with the original samples.",
    },
    id: "fourier-neural-operator",
    name: "Fourier Neural Operator",
    category: "ml-ai",
    complexity: { time: "O(n^2 + n * k)", space: "O(n)" },
    defaultInput: { signal: FALLBACK },
    visualType: "array",
    run,
    pseudocode: [
        "lift the input signal into a feature vector",
        "compute the discrete Fourier transform of the features",
        "keep the lowest k frequency modes",
        "multiply each kept mode by its learned complex weight",
        "zero the discarded high frequencies",
        "invert the transform back to the physical domain",
        "add the residual connection and project to the output",
        "done: report the filtered output signal",
    ],
};

export default module;
