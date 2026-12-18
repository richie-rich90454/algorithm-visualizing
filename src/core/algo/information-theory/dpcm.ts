/**
 * dpcm.ts - Differential Pulse Code Modulation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Adjacent signal samples are usually similar, so transmitting each value
 * whole wastes bits. DPCM transmits the difference from a prediction instead:
 * the predictor is the previous reconstructed sample, and the residual is
 * quantized to a multiple of a step size:
 *
 *   e_i = x_i - prediction          (residual)
 *   q_i = round(e_i / step)          (code word)
 *   x'_i = prediction + q_i · step   (reconstruction)
 *   prediction <- x'_i
 *
 * The decoder mirrors the last two lines using only the codes, so it rebuilds
 * the same reconstruction without ever seeing the original. The quantization
 * error is bounded by half a step, and smooth signals produce small codes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n samples
 *   Space: O(n) for the code stream and the reconstruction
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per sample, labeled with its value.
 *   - The sample being encoded is YELLOW (comparing); encoded samples are GREEN.
 *   - meta carries the codes, the reconstruction, and the squared error.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    signal?: number[];
    step?: number;
}

const DEFAULT_SIGNAL = [0, 1, 3, 2, 5, 4, 7, 6, 9];
const DEFAULT_STEP = 2;

function normalize(input: unknown): { signal: number[]; step: number } {
    const task = (input as Task | null) ?? {};
    const signal = Array.isArray(task.signal)
        ? task.signal
              .map((value) => Number(value))
              .filter((value) => Number.isFinite(value))
              .slice(0, 64)
        : [];
    const step = Number.isFinite(task.step)
        ? Math.max(0.1, Math.min(1000, Number(task.step)))
        : DEFAULT_STEP;
    return { signal: signal.length > 0 ? signal : [...DEFAULT_SIGNAL], step };
}

const round6 = (value: number): number => Number(value.toFixed(6));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { signal, step } = normalize(input);
    const n = signal.length;
    const codes: number[] = [];
    const reconstructed: number[] = [signal[0] as number];
    const errors: number[] = [0];
    let prediction = signal[0] as number;
    let current = -1;
    let stepNumber = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = signal.map((value, index) => {
            let state: EntityState = "idle";
            if (index === current) state = "comparing";
            else if (index < current) state = "sorted";
            return {
                id: `sample-${index}`,
                type: "bar" as const,
                label: String(value),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: Math.abs(value),
                metadata: { index, reconstructed: reconstructed[index] ?? value },
            };
        });
        const mse =
            errors.length > 0
                ? errors.reduce((sum, error) => sum + error * error, 0) / errors.length
                : 0;
        return {
            stepNumber: stepNumber++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                step,
                prediction,
                codes: [...codes],
                reconstructed: reconstructed.map(round6),
                errors: errors.map(round6),
                mse: round6(mse),
                ...extra,
            },
        };
    };

    yield frame(`Read ${n} sample(s) and the quantizer step ${step}.`, 0);

    const first = signal[0] as number;
    prediction = first;
    reconstructed[0] = first;
    yield frame(
        `Initialize the predictor and the reconstruction with the first sample ${first}.`,
        1,
        {
            prediction: first,
        },
    );

    for (let i = 1; i < n; i += 1) {
        current = i;
        const value = signal[i] as number;
        yield frame(`Take sample ${i}: ${value}.`, 2, { index: i });

        const residual = value - prediction;
        yield frame(`Residual e = ${value} - ${prediction} = ${residual}.`, 3, {
            index: i,
            residual,
        });

        const code = Math.round(residual / step);
        codes[i - 1] = code;
        yield frame(`Quantize: q = round(${residual} / ${step}) = ${code}.`, 4, { index: i, code });

        const recon = prediction + code * step;
        reconstructed[i] = recon;
        yield frame(`Reconstruct: ${prediction} + ${code} · ${step} = ${recon}.`, 5, {
            index: i,
            code,
            reconstructed: recon,
        });

        prediction = recon;
        yield frame(`Predictor becomes ${prediction}.`, 5, { index: i, prediction });

        const error = value - recon;
        errors[i] = error;
        yield frame(
            `Quantization error = ${value} - ${recon} = ${error}; |error| is at most ${step / 2}.`,
            5,
            {
                index: i,
                error,
            },
        );
    }

    current = -1;
    const mse =
        errors.length > 0
            ? errors.reduce((sum, error) => sum + error * error, 0) / errors.length
            : 0;
    yield frame(
        `Done: ${codes.length} code(s) [${codes.join(", ")}] rebuild the signal with mean squared error ${mse.toFixed(4)}.`,
        6,
        { mse: round6(mse) },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Neighboring samples of a smooth signal are close, so the difference from the last reconstruction is small and needs fewer bits than the sample itself. DPCM sends only that difference, quantized to a fixed step, and both sides rebuild the signal by adding the decoded difference back to the same predictor. Coarse steps shrink the code stream but enlarge the error; fine steps do the opposite.",
        invariants: [
            "The decoder reconstructs from the codes alone, using the same predictor update.",
            "The reconstruction error of an encoded sample is at most half the step size.",
            "A constant signal produces all-zero codes and an exact reconstruction.",
            "The predictor always equals the most recent reconstruction.",
        ],
        correctness:
            "The encoder and decoder share the predictor state. Assume both hold the same prediction before sample i. The encoder sends q_i = round(e_i / step) and both compute prediction + q_i · step, so they land on the same reconstruction and the same next prediction. By induction the decoder reproduces every reconstruction exactly. Since rounding moves the residual by at most half a step, the error is bounded by step / 2.",
        complexityRationale:
            "Each sample does a constant number of arithmetic operations, so the time is linear. The code stream, reconstruction, and error arrays each hold one entry per sample, giving O(n) space.",
        uses: [
            "Speech coding, where adjacent samples are strongly correlated",
            "Lossless and near-lossless audio and image compression",
            "Telemetry links that send deltas instead of absolute values",
            "Predictive coding as a front end for entropy coders",
        ],
        references: [
            "C. E. Shannon, A mathematical theory of communication, Bell System Technical Journal, 1948",
            "N. S. Jayant and P. Noll, Digital Coding of Waveforms, Prentice Hall, 1984",
            "T. M. Cover and J. A. Thomas, Elements of Information Theory, Chapter 13",
        ],
        workedExample:
            "For 0, 1, 3 with step 2: the predictor starts at 0. Sample 1 gives residual 1, code round(0.5) = 1, reconstruction 2. Sample 3 gives residual 1, code 1, reconstruction 4. The codes are 1, 1 and the errors are -1, -1, each within half a step.",
    },
    id: "dpcm",
    name: "Differential Pulse Code Modulation",
    category: "information-theory",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { signal: [...DEFAULT_SIGNAL], step: DEFAULT_STEP },
    visualType: "array",
    run,
    pseudocode: [
        "read the samples x[0..n-1] and the quantizer step",
        "prediction <- x[0]; reconstruction[0] <- x[0]",
        "for i from 1 to n - 1",
        "  residual <- x[i] - prediction",
        "  code <- round(residual / step)",
        "  reconstruction[i] <- prediction + code · step;   prediction <- reconstruction[i];   error[i] <- x[i] - reconstruction[i]",
        "done: emit the code stream and the reconstruction error",
    ],
};

export default module;
