/**
 * real-cepstrum.ts - Real cepstrum of a short signal by direct transforms.
 *
 * The real cepstrum is the inverse Fourier transform of the log magnitude
 * spectrum:
 *
 *   c[n] = IDFT( ln |DFT(x)[k]| )
 *
 * It is a "spectrum of a spectrum": periodic structure in the log magnitude,
 * such as the comb caused by an echo, shows up as a peak at the echo delay,
 * called the quefrency. This module uses the direct O(n^2) transform so the
 * arithmetic stays visible for short educational signals.
 *
 *   Time:  O(n^2)
 *   Space: O(n)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Complex {
    re: number;
    im: number;
}

function dft(signal: number[]): Complex[] {
    const n = signal.length;
    const out: Complex[] = [];
    for (let k = 0; k < n; k += 1) {
        let re = 0;
        let im = 0;
        for (let t = 0; t < n; t += 1) {
            const angle = (-2 * Math.PI * k * t) / n;
            const sample = signal[t] as number;
            re += sample * Math.cos(angle);
            im += sample * Math.sin(angle);
        }
        out.push({ re, im });
    }
    return out;
}

function inverseReal(spectrum: Complex[]): number[] {
    const n = spectrum.length;
    const out: number[] = [];
    for (let t = 0; t < n; t += 1) {
        let sum = 0;
        for (let k = 0; k < n; k += 1) {
            const bin = spectrum[k] as Complex;
            const angle = (2 * Math.PI * k * t) / n;
            sum += bin.re * Math.cos(angle) - bin.im * Math.sin(angle);
        }
        out.push(sum / n);
    }
    return out;
}

function bars(values: number[], active: number): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: value.toFixed(3),
        value,
        state: (index === active ? "active" : index < active ? "sorted" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { signal?: number[] } | null) ?? {};
    const raw = Array.isArray(task.signal) ? task.signal : [1, 0, 0, 0, 0.5, 0, 0, 0];
    const signal = raw
        .filter((value): value is number => typeof value === "number" && Number.isFinite(value))
        .slice(0, 32);
    while (signal.length < 4) signal.push(0);
    const epsilon = 1e-12;

    let display = signal.slice();
    let step = 0;

    const frame = (description: string, codeLineNumber: number, active: number, meta: VisualFrame["meta"]): VisualFrame => ({
        stepNumber: step,
        entities: bars(display, active),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta,
    });

    yield frame(`Start with the ${signal.length}-sample signal.`, 0, signal.length - 1, { signal: signal.slice() });
    step += 1;

    const spectrum = dft(signal);
    const magnitudes = spectrum.map((bin) => Math.hypot(bin.re, bin.im));
    display = magnitudes;
    yield frame("Compute the discrete Fourier transform and its magnitudes.", 1, magnitudes.length - 1, {
        magnitudes,
    });
    step += 1;

    const clamped = magnitudes.map((value) => Math.max(value, epsilon));
    display = clamped;
    yield frame(`Clamp every magnitude to at least ${epsilon}.`, 2, clamped.length - 1, { magnitudes: clamped });
    step += 1;

    const logMagnitudes = clamped.map((value) => Math.log(value));
    display = logMagnitudes;
    yield frame("Take the natural logarithm of each magnitude.", 3, logMagnitudes.length - 1, { logMagnitudes });
    step += 1;

    const logSpectrum = logMagnitudes.map((value) => ({ re: value, im: 0 }));
    const cepstrum = inverseReal(logSpectrum);
    display = cepstrum;
    yield frame("Apply the inverse transform to the log magnitudes.", 4, cepstrum.length - 1, { cepstrum });
    step += 1;

    let peak = 1;
    for (let index = 1; index <= Math.floor(cepstrum.length / 2); index += 1) {
        if ((cepstrum[index] as number) > (cepstrum[peak] as number)) peak = index;
    }
    yield frame(`Locate the largest cepstral value in the first half: quefrency ${peak}.`, 5, peak, {
        cepstrum,
        peakQuefrency: peak,
        peakValue: cepstrum[peak],
    });
    step += 1;

    yield frame(`Done: the cepstrum has ${cepstrum.length} values with its peak at quefrency ${peak}.`, 6, peak, {
        signal: signal.slice(),
        cepstrum,
        peakQuefrency: peak,
    });
}

const module: AlgorithmModule = {
    id: "real-cepstrum",
    name: "Real Cepstrum",
    category: "math",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { signal: [1, 0, 0, 0, 0.5, 0, 0, 0] },
    visualType: "array",
    run,
    pseudocode: [
        "start with the signal x and its length n",
        "compute the discrete Fourier transform X[k]",
        "take the magnitude of each bin, clamping zeros to epsilon",
        "take the natural logarithm of each magnitude",
        "apply the inverse discrete Fourier transform",
        "keep the real part as the cepstrum and find its peak quefrency",
        "done: report the cepstrum and the peak quefrency",
    ],
    education: {
        intuition:
            "A spectrum tells you which frequencies are present; a cepstrum tells you how they are spaced. Taking the logarithm turns a product of spectral envelopes into a sum, and the inverse transform of that sum separates the slow envelope from the fast periodic ripple. An echo produces a ripple whose period is the echo delay, so the cepstrum peaks at that delay.",
        invariants: [
            "The cepstrum is real because the log magnitude spectrum is symmetric and real.",
            "Clamping keeps the logarithm finite even for bins with zero magnitude.",
            "The peak quefrency is an index into the same n-point grid as the input.",
        ],
        correctness:
            "The direct DFT computes X[k] = sum x[t] exp(-2 pi i k t / n) exactly up to floating-point rounding. The log magnitude is a real sequence, and its inverse transform is the real cepstrum by definition. For an impulse followed by an echo at delay d, the magnitude is |1 + a exp(-2 pi i k d / n)|, whose log is periodic in k with period n/d, so the inverse transform concentrates energy at quefrency d.",
        complexityRationale:
            "Both transforms evaluate n outputs, each a sum over n inputs, so the time is O(n^2). The spectrum, magnitudes, logarithms, and cepstrum each hold n values, so the space is O(n).",
        uses: [
            "Echo and pitch detection in audio",
            "Speech analysis and homomorphic filtering",
            "Vibration diagnostics for rotating machinery",
        ],
        references: [
            "Bogert, Healy, and Tukey, The Quefrency Analysis of Time Series for Echoes, Proceedings of the Symposium on Time Series Analysis, 1963",
            "Oppenheim and Schafer, Discrete-Time Signal Processing, Pearson, 2010",
        ],
        workedExample:
            "Take the 8-sample signal 1, 0, 0, 0, 0.5, 0, 0, 0, an impulse plus a half-strength echo four samples later. The log magnitude ripples with period two bins, and the inverse transform puts a clear peak at quefrency 4, recovering the echo delay.",
    },
};

export default module;
