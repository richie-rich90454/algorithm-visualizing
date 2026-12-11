/**
 * multitaper-spectral-estimation.ts - Multitaper Spectral Estimation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A single periodogram is noisy: its variance does not shrink as the record
 * grows. Multitaper estimation averages several independent tapered
 * periodograms of the same signal. Each taper concentrates energy in the
 * center of the band, so averaging K of them lowers variance while keeping
 * leakage under control. This module uses the sine tapers of Riedel and
 * Sidorenko, which are orthogonal and have unit energy in closed form.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(K * N^2) for K tapers over N samples and N/2 bins
 *   Space: O(N + bins)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per one-sided frequency bin.
 *   - The bin being accumulated is yellow; revealed bins are green.
 *   - The final frame reports the peak frequency and the periodogram.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface MultitaperInput {
    signal?: number[];
    tapers?: number;
    samplingRate?: number;
    points?: number;
    seed?: number;
}

function makeUniform(seed: number): () => number {
    let state = (seed >>> 0) || 1;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return (state + 0.5) / 4294967296;
    };
}

/** K orthogonal sine tapers of length N, each with unit energy. */
export function sineTapers(N: number, K: number): number[][] {
    const tapers: number[][] = [];
    const norm = Math.sqrt(2 / (N + 1));
    for (let k = 0; k < K; k += 1) {
        const taper: number[] = [];
        for (let t = 0; t < N; t += 1) {
            taper.push(norm * Math.sin((Math.PI * (k + 1) * (t + 1)) / (N + 1)));
        }
        tapers.push(taper);
    }
    return tapers;
}

/** Squared magnitude of the DFT of a real sequence at bin j. */
function power(sequence: number[], bin: number): number {
    const N = sequence.length;
    let real = 0;
    let imaginary = 0;
    for (let t = 0; t < N; t += 1) {
        const angle = (2 * Math.PI * bin * t) / N;
        real += (sequence[t] ?? 0) * Math.cos(angle);
        imaginary -= (sequence[t] ?? 0) * Math.sin(angle);
    }
    return real * real + imaginary * imaginary;
}

function makeBars(spectrum: number[], revealed: number, done: boolean): VisualEntity[] {
    return spectrum.map((value, index) => {
        let state: EntityState = "idle";
        if (done) state = "sorted";
        else if (index < revealed) state = index === revealed - 1 ? "comparing" : "sorted";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `${index}: ${value.toFixed(4)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { bin: index, power: value },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MultitaperInput | null) ?? {};
    const N = Math.max(8, Math.min(256, Math.floor(task.points ?? 64)));
    const K = Math.max(1, Math.min(16, Math.floor(task.tapers ?? 4)));
    const samplingRate = typeof task.samplingRate === "number" && task.samplingRate > 0 ? task.samplingRate : 1;
    let signal: number[];
    if (Array.isArray(task.signal) && task.signal.length >= 2) {
        signal = [...task.signal];
    } else {
        const uniform = makeUniform(typeof task.seed === "number" ? (task.seed >>> 0) : 12345);
        signal = Array.from({ length: N }, (_, t) =>
            Math.sin(2 * Math.PI * 0.1 * t) + 0.5 * Math.sin(2 * Math.PI * 0.25 * t) + 0.2 * (uniform() - 0.5),
        );
    }
    const length = signal.length;
    const half = Math.floor(length / 2);
    const bins = half + 1;
    const tapers = sineTapers(length, K);
    const raw = new Array<number>(bins).fill(0);
    const periodogram = new Array<number>(bins).fill(0);
    const scaled = new Array<number>(bins).fill(0);

    let step = 0;
    const emit = (revealed: number, done: boolean, description: string, codeLineNumber: number, extra: Record<string, number | number[] | boolean>): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(scaled, revealed, done),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            length,
            bins,
            tapers: K,
            samplingRate,
            spectrum: [...scaled],
            raw: [...raw],
            periodogram: [...periodogram],
            peakBin: scaled.reduce((best, value, j) => (value > (scaled[best] ?? 0) ? j : best), 0),
            ...extra,
        },
    });

    yield emit(0, false, `Multitaper spectrum of ${length} samples with ${K} sine tapers.`, 0, {});
    yield emit(0, false, `Built ${K} orthogonal sine tapers of unit energy.`, 1, { taperEnergies: tapers.map((taper) => taper.reduce((sum, w) => sum + w * w, 0)) });

    for (let k = 0; k < K; k += 1) {
        const taper = tapers[k] as number[];
        const tapered = signal.map((value, t) => value * (taper[t] as number));
        yield emit(0, false, `Taper ${k}: multiplied the signal pointwise by its weights.`, 2, { taper: k });
        for (let bin = 0; bin < bins; bin += 1) {
            raw[bin] = (raw[bin] ?? 0) + power(tapered, bin) / K;
        }
        yield emit(0, false, `Taper ${k}: accumulated its squared Fourier magnitudes into the average.`, 3, { taper: k });
    }

    for (let bin = 0; bin < bins; bin += 1) {
        yield emit(bin + 1, false, `Bin ${bin}: averaged power ${(raw[bin] ?? 0).toFixed(4)} over ${K} tapers.`, 4, { bin });
    }

    for (let bin = 0; bin < bins; bin += 1) {
        periodogram[bin] = power(signal, bin);
    }
    yield emit(bins, false, `Plain periodogram computed for comparison.`, 5, {});

    for (let bin = 0; bin < bins; bin += 1) {
        const oneSided = bin === 0 || (length % 2 === 0 && bin === half) ? 1 : 2;
        scaled[bin] = oneSided * (raw[bin] ?? 0);
    }
    yield emit(bins, false, `Applied one-sided scaling: interior bins doubled, DC and Nyquist kept single.`, 6, {});

    const peak = scaled.reduce((best, value, bin) => (value > (scaled[best] ?? 0) ? bin : best), 0);
    yield emit(bins, true, `Done: peak at bin ${peak}, frequency ${((peak * samplingRate) / length).toFixed(4)}.`, 7, { peakFrequency: (peak * samplingRate) / length });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "One periodogram is as noisy as the data is short: doubling the record doubles the number of bins but each bin's variance stays put. Averaging several tapered copies of the same signal fixes that. The tapers are orthogonal, so their estimates are nearly independent, and each is concentrated in the band so the average does not smear sharp peaks.",
        invariants: [
            "Each sine taper has unit energy: the sum of its squared weights is one.",
            "Every spectral estimate is a nonnegative average of squared magnitudes.",
            "The one-sided spectrum equals the two-sided one after doubling interior bins.",
            "The peak bin is the largest scaled value.",
        ],
        correctness:
            "For a real signal the Fourier magnitudes are symmetric, so summing the one-sided bins with interior weights of two reproduces the full two-sided power exactly. Each taper's periodogram is a nonnegative quadratic form of the data, and averaging them keeps it nonnegative. Orthogonality of the sine tapers makes the tapered transforms nearly uncorrelated, which is what reduces variance. By Parseval each taper's full-band power equals the length times the energy of the tapered signal, which the tests check independently.",
        complexityRationale:
            "There are K tapers and about N over two bins, and each tapered transform sums over N samples for every bin, giving O(K N^2) time. The signal, taper, and spectrum arrays are linear in N, so space is O(N).",
        uses: [
            "Detecting oscillations in climate and geophysical records",
            "Robust power spectra for short or noisy signals",
            "EEG and other biomedical time-series analysis",
        ],
        references: [
            "Thomson, Spectrum estimation and harmonic analysis, Proceedings of the IEEE 1982",
            "Riedel and Sidorenko, Minimum bias multiple taper spectral estimation, IEEE Transactions on Signal Processing 1995",
            "Percival and Walden, Spectral Analysis for Physical Applications, 1993",
        ],
        workedExample:
            "For a pure cosine at frequency one tenth of the sampling rate and 64 samples, the multitaper spectrum peaks at bin 6 or 7 (0.094 or 0.109 cycles per sample), and every taper has squared weights summing to one.",
    },
    id: "multitaper-spectral-estimation",
    name: "Multitaper Spectral Estimation",
    category: "statistics-probability",
    complexity: { time: "O(K * N^2)", space: "O(N + bins)" },
    defaultInput: { points: 64, tapers: 4, samplingRate: 1, seed: 12345 },
    visualType: "array",
    run,
    pseudocode: [
        "read the signal, the number of tapers, and the sampling rate",
        "build K orthogonal sine tapers over the record length",
        "for each taper multiply the signal pointwise by its weights",
        "compute the tapered discrete Fourier transform on every frequency bin",
        "average the squared magnitudes across tapers to form the multitaper spectrum",
        "compute the plain periodogram from the untapered transform",
        "double the interior one-sided bins and keep the DC and Nyquist bins single",
        "done: report the spectrum, the periodogram, and the peak frequency",
    ],
};

export default module;
