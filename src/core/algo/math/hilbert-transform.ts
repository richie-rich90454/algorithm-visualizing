/**
 * hilbert-transform.ts - Discrete Hilbert transform through the FFT.
 *
 * The Hilbert transform shifts every frequency component by 90 degrees: it
 * multiplies positive frequencies by -i, negative frequencies by +i, and
 * leaves DC and Nyquist alone. Applying that weighting in the frequency
 * domain and transforming back gives the transform of a real signal, which
 * is the imaginary part of its analytic signal.
 *
 *   Time:  O(n log n) for n samples
 *   Space: O(n) for the working spectrum
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_SIGNAL = [1, 2, 3, 4, 0, -1, -2, 1];

function bar(
    index: number,
    label: string,
    value: number,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id: `bar-${index}`,
        type: "bar",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    };
}

function fft(re: number[], im: number[], inverse: boolean): void {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i += 1) {
        let bit = n >> 1;
        for (; j & bit; bit >>= 1) j ^= bit;
        j ^= bit;
        if (i < j) {
            const tr = re[i] ?? 0;
            re[i] = re[j] ?? 0;
            re[j] = tr;
            const ti = im[i] ?? 0;
            im[i] = im[j] ?? 0;
            im[j] = ti;
        }
    }
    for (let len = 2; len <= n; len <<= 1) {
        const angle = ((inverse ? 2 : -2) * Math.PI) / len;
        const wRe = Math.cos(angle);
        const wIm = Math.sin(angle);
        for (let start = 0; start < n; start += len) {
            let curRe = 1;
            let curIm = 0;
            for (let j = 0; j < len / 2; j += 1) {
                const aRe = re[start + j] ?? 0;
                const aIm = im[start + j] ?? 0;
                const bRe = re[start + j + len / 2] ?? 0;
                const bIm = im[start + j + len / 2] ?? 0;
                const vRe = bRe * curRe - bIm * curIm;
                const vIm = bRe * curIm + bIm * curRe;
                re[start + j] = aRe + vRe;
                im[start + j] = aIm + vIm;
                re[start + j + len / 2] = aRe - vRe;
                im[start + j + len / 2] = aIm - vIm;
                const nextRe = curRe * wRe - curIm * wIm;
                curIm = curRe * wIm + curIm * wRe;
                curRe = nextRe;
            }
        }
    }
    if (inverse) {
        for (let i = 0; i < n; i += 1) {
            re[i] = (re[i] ?? 0) / n;
            im[i] = (im[i] ?? 0) / n;
        }
    }
}

function readSignal(input: unknown): number[] {
    const task = (input as { signal?: unknown } | null) ?? {};
    if (!Array.isArray(task.signal)) return DEFAULT_SIGNAL;
    const signal = task.signal.filter(
        (value): value is number => typeof value === "number" && Number.isFinite(value),
    );
    return signal.length > 0 ? signal.slice(0, 256) : DEFAULT_SIGNAL;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const raw = readSignal(input);
    let n = 1;
    while (n < raw.length) n <<= 1;
    const re = Array.from({ length: n }, (_, index) => raw[index] ?? 0);
    const im = new Array<number>(n).fill(0);
    let step = 0;
    let display = [...re];
    let active = -1;

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities = display.map((value, index) =>
            bar(
                index,
                Number.isInteger(value) ? `${value}` : value.toFixed(3),
                value,
                index === active ? "comparing" : "idle",
            ),
        );
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { length: n, ...meta },
        };
    };

    const magnitudes = (): number[] => re.map((value, index) => Math.hypot(value, im[index] ?? 0));

    yield frame(`Use the ${raw.length} input samples, zero-padded to ${n}.`, 0, {
        values: [...display],
    });
    step += 1;

    fft(re, im, false);
    display = magnitudes();
    yield frame("Forward FFT: the signal is now a spectrum.", 1, { magnitude: [...display] });
    step += 1;

    active = 0;
    yield frame("Visit every frequency bin and decide its weight.", 2);
    step += 1;

    re[0] = 0;
    im[0] = 0;
    if (n >= 2) {
        re[n / 2] = 0;
        im[n / 2] = 0;
    }
    display = magnitudes();
    yield frame("Zero the DC bin and the Nyquist bin: they have no 90-degree shift.", 3);
    step += 1;

    for (let k = 1; k < n; k += 1) {
        if (k === n / 2) continue;
        const a = re[k] ?? 0;
        const b = im[k] ?? 0;
        if (k < n / 2) {
            re[k] = b;
            im[k] = -a;
        } else {
            re[k] = -b;
            im[k] = a;
        }
        active = k;
        display = magnitudes();
        yield frame(
            `Bin ${k} is a ${k < n / 2 ? "positive" : "negative"} frequency, so multiply it by ${k < n / 2 ? "−i" : "+i"}.`,
            4,
        );
        step += 1;
    }

    fft(re, im, true);
    display = re.map((value) => (Math.abs(value) < 1e-12 ? 0 : value));
    yield frame("Inverse FFT: the weighted spectrum returns to the sample domain.", 5, {
        output: [...display],
    });
    step += 1;

    active = -1;
    yield frame("Done: the real part is the Hilbert transform of the input.", 6, {
        output: [...display],
    });
}

const module: AlgorithmModule = {
    id: "hilbert-transform",
    name: "Hilbert Transform",
    category: "math",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { signal: DEFAULT_SIGNAL },
    visualType: "array",
    run,
    pseudocode: [
        "x ← copy of the signal, zero-padded to a power of two",
        "X ← forward FFT of x",
        "for each frequency bin k:",
        "zero the DC and Nyquist bins",
        "multiply positive frequencies by −i and negative ones by +i",
        "h ← inverse FFT of the weighted spectrum",
        "done: h is the Hilbert transform of x",
    ],
    education: {
        intuition:
            "A real signal can be split into positive- and negative-frequency parts. The analytic signal keeps only the positive part, and its imaginary component is the Hilbert transform. Working in the frequency domain makes this easy: transform, rotate each frequency by 90 degrees, and transform back.",
        invariants: [
            "DC and Nyquist are untouched because they have no phase to shift.",
            "The weighting is conjugate-symmetric, so the inverse transform is real.",
            "For a pure cosine the result is the matching sine.",
        ],
        correctness:
            "The Hilbert transform has frequency response -i·sign(ω). Multiplying the spectrum bin by bin by that response and inverting the FFT applies the response exactly, so the output is the desired 90-degree phase-shifted signal. Hermitian symmetry is preserved by the weighting, which keeps the result real.",
        complexityRationale:
            "Two FFTs cost O(n log n) each and the per-bin weighting is linear, so the total is O(n log n). The spectrum needs one complex array of n entries.",
        uses: [
            "Computing envelope and instantaneous phase of a signal",
            "Single-sideband modulation in communications",
            "Seismic and audio attribute analysis",
        ],
        references: [
            "Oppenheim and Schafer, Discrete-Time Signal Processing, analytic signals chapter",
            "Marple, Computing the Discrete-Time Analytic Signal via FFT, IEEE Transactions on Signal Processing, 1999",
        ],
        workedExample:
            "For cos(2*pi*k*n/N) with 0 < k < N/2 the transform is sin(2*pi*k*n/N): the cosine's spectrum is rotated by 90 degrees into the sine's spectrum.",
    },
};

export default module;
