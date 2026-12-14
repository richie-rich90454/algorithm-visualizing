/**
 * delta-sigma-modulation.ts – First-Order Delta-Sigma Modulation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Delta-sigma modulation trades amplitude resolution for time resolution. An
 * accumulator carries the running quantization error:
 *
 *   e <- e + x          (integrate the input)
 *   q <- round(e / step) (quantize to a coarse level)
 *   y <- q · step        (the transmitted code)
 *   e <- e - y           (feed the error back)
 *
 * The output y only takes multiples of the step, but the fed-back error makes
 * its running average track the input. The residual after each step is at most
 * half a step, which is the noise-shaping property the decoder relies on when
 * it low-pass filters the received codes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n samples
 *   Space: O(n) for the codes and outputs
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per sample, labeled with its value.
 *   - The sample being processed is YELLOW; finished samples are GREEN.
 *   - Metadata carries the codes, outputs, residuals, and running means.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    signal?: number[];
    step?: number;
}

const DEFAULT_SIGNAL = [3, 4, 5, 5, 6, 5, 4, 3, 2];
const DEFAULT_STEP = 2;

function normalize(input: unknown): { signal: number[]; step: number } {
    const task = (input as Task | null) ?? {};
    const signal = Array.isArray(task.signal)
        ? task.signal
              .map(Number)
              .filter((value) => Number.isFinite(value))
              .slice(0, 64)
        : [];
    const step = Number.isFinite(task.step)
        ? Math.max(0.1, Math.min(1000, Number(task.step)))
        : DEFAULT_STEP;
    return { signal: signal.length > 0 ? signal : [...DEFAULT_SIGNAL], step };
}

const round6 = (value: number): number => Number(value.toFixed(6));
const mean = (values: number[]): number =>
    values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { signal, step } = normalize(input);
    const codes: number[] = [];
    const outputs: number[] = [];
    const residuals: number[] = [];
    let error = 0;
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
                metadata: { index, output: outputs[index] ?? 0 },
            };
        });
        return {
            stepNumber: stepNumber++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                step,
                error: round6(error),
                codes: [...codes],
                outputs: [...outputs],
                residuals: residuals.map(round6),
                meanInput: round6(mean(signal.slice(0, Math.max(0, current + 1)))),
                meanOutput: round6(mean(outputs)),
                ...extra,
            },
        };
    };

    yield frame(`Read ${signal.length} sample(s) and the step size ${step}.`, 0);
    yield frame(`Start the accumulated error at zero.`, 1);
    for (let i = 0; i < signal.length; i += 1) {
        current = i;
        const value = signal[i] as number;
        error += value;
        yield frame(`Add sample ${value}: accumulated error becomes ${round6(error)}.`, 2);
        const code = Math.round(error / step);
        yield frame(`Quantize ${round6(error)} / ${step} to the nearest integer: code ${code}.`, 3);
        const output = code * step;
        error -= output;
        codes.push(code);
        outputs.push(output);
        residuals.push(error);
        yield frame(
            `Transmit ${output} and feed back the residual ${round6(error)}, which is within half a step.`,
            4,
            { index: i, code, output },
        );
    }
    current = -1;
    yield frame(
        `The residuals stay bounded, so their average cancels: mean input ${round6(mean(signal))}, mean output ${round6(mean(outputs))}.`,
        5,
    );
    yield frame(
        `Done: ${codes.length} code(s) [${codes.join(", ")}] reconstruct the signal by low-pass filtering.`,
        6,
        {
            meanInput: round6(mean(signal)),
            meanOutput: round6(mean(outputs)),
        },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A one-bit or few-level quantizer cannot represent a smooth signal directly, but it can represent it on average. Delta-sigma modulation integrates the input, snaps the integral to the nearest coarse level, sends that level, and subtracts it again. The leftover error keeps pushing the next decision, so the output oscillates around the input and its local average follows the signal closely.",
        invariants: [
            "After every sample the residual error is at most half a step in magnitude.",
            "Each output is an integer multiple of the step.",
            "The running average of the outputs tracks the running average of the inputs.",
        ],
        correctness:
            "Let e_i be the error after sample i. The update is e_i = e_{i-1} + x_i - y_i, where y_i is the nearest multiple of the step to e_{i-1} + x_i. Rounding guarantees |e_i| <= step / 2. Summing the update over i gives the sum of outputs equal to the sum of inputs minus the final error, so the mean output differs from the mean input by at most step / (2n). The decoder receives exactly the y_i, so it can recover the signal up to that small, high-frequency error.",
        complexityRationale:
            "Each sample performs one addition, one division with rounding, and one subtraction, so the loop is linear. Storing the codes, outputs, and residuals takes one entry per sample.",
        uses: [
            "Oversampled analog-to-digital converters",
            "Class-D audio amplifiers and pulse-density modulation",
            "Low-cost sensor interfaces that trade speed for resolution",
            "Noise shaping before decimation in signal pipelines",
        ],
        references: [
            "Inose and Yasuda, A Unity Bit Coding Method by Negative Feedback, Proceedings of the IEEE, 1963",
            "Norsworthy, Schreier, and Temes, Delta-Sigma Data Converters, IEEE Press, 1997",
            "Gray, Oversampled Sigma-Delta Modulation, IEEE Transactions on Communications, 1987",
        ],
        workedExample:
            "With step 2 and samples 3, 4: the error starts at 0. Adding 3 gives 3, which rounds to code 2 and output 4, leaving error -1. Adding 4 gives 3, which again rounds to code 2 and output 4, leaving error -1. The outputs 4, 4 average to 4 while the inputs 3, 4 average to 3.5, and the gap is the bounded residual divided by the sample count.",
    },
    id: "delta-sigma-modulation",
    name: "Delta-Sigma Modulation",
    category: "information-theory",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { signal: [...DEFAULT_SIGNAL], step: DEFAULT_STEP },
    visualType: "array",
    run,
    pseudocode: [
        "read the samples and the step size",
        "keep an accumulated error starting at zero",
        "for each sample, add it to the accumulated error",
        "quantize the accumulated error to the nearest multiple of the step",
        "output that multiple and subtract it from the accumulated error",
        "the residual stays within half a step, so its average cancels",
        "done: report the codes, outputs, and residual error",
    ],
};

export default module;
