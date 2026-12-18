/**
 * goertzel-algorithm.ts - Goertzel Single-Bin DFT
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Goertzel algorithm evaluates one bin of the discrete Fourier transform
 * with a second-order recurrence instead of a full FFT. For a chosen bin k it
 * runs a resonator whose coefficient is twice the cosine of the bin angle,
 * feeding each sample once. After the last sample a short combination of the
 * two stored states yields the complex bin value, and its squared magnitude is
 * the power at that frequency. When only a few bins matter, as in DTMF tone
 * detection, this costs O(N) per bin rather than O(N log N) for the whole FFT.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N) for N samples and one bin
 *   Space: O(1) working state, O(N) for the displayed samples
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per input sample; the sample being absorbed is yellow.
 *   - Absorbed samples turn green.
 *   - Metadata carries the two recurrence states, the bin value, and power.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface GoertzelInput {
    samples?: number[];
    k?: number;
}

/** Build one bar per sample. */
function makeBars(samples: number[], current: number, done: boolean): VisualEntity[] {
    return samples.map((value, index) => {
        let state: EntityState = "idle";
        if (done || index < current) state = "sorted";
        else if (index === current) state = "comparing";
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
            metadata: { index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GoertzelInput | null) ?? {};
    const samples = Array.isArray(task.samples)
        ? task.samples.filter(
              (value): value is number => typeof value === "number" && Number.isFinite(value),
          )
        : [1, 2, 3, 4, 3, 2, 1, 0, -1, -2, -3, -4];
    const data = samples.length >= 2 ? samples : [1, 0];
    const n = data.length;
    const k = typeof task.k === "number" ? Math.max(0, Math.min(n - 1, Math.floor(task.k))) : 3;
    const angle = (2 * Math.PI * k) / n;
    const coefficient = 2 * Math.cos(angle);

    let previous = 0;
    let secondPrevious = 0;

    const meta = (index: number) => ({
        n,
        k,
        angle,
        coefficient,
        previous,
        secondPrevious,
        real: 0,
        imaginary: 0,
        power: 0,
        index,
    });

    yield {
        stepNumber: 0,
        entities: makeBars(data, -1, false),
        edges: [],
        description: `Evaluating bin ${k} of a length-${n} signal with the Goertzel recurrence.`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta(-1),
    };
    yield {
        stepNumber: 1,
        entities: makeBars(data, -1, false),
        edges: [],
        description: `Bin angle is 2 pi times ${k} over ${n} = ${angle.toFixed(6)}; coefficient is ${coefficient.toFixed(6)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: meta(-1),
    };
    yield {
        stepNumber: 2,
        entities: makeBars(data, -1, false),
        edges: [],
        description: "Both recurrence states start at zero.",
        codeLineNumber: 2,
        layout: "array",
        meta: meta(-1),
    };

    let step = 3;
    for (let index = 0; index < n; index += 1) {
        const sample = data[index] ?? 0;
        const next = sample + coefficient * previous - secondPrevious;
        yield {
            stepNumber: step,
            entities: makeBars(data, index, false),
            edges: [],
            description: `Sample ${index} = ${sample.toFixed(3)}: state becomes ${next.toFixed(6)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { ...meta(index), next },
        };
        step += 1;

        secondPrevious = previous;
        previous = next;
        yield {
            stepNumber: step,
            entities: makeBars(data, index, false),
            edges: [],
            description: `Shift: previous is ${previous.toFixed(6)} and second previous is ${secondPrevious.toFixed(6)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { ...meta(index), next },
        };
        step += 1;
    }

    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const real = previous * cosine - secondPrevious;
    const imaginary = previous * sine;
    const power = real * real + imaginary * imaginary;

    yield {
        stepNumber: step,
        entities: makeBars(data, n - 1, false),
        edges: [],
        description: `Real part of bin ${k} is ${real.toFixed(6)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { ...meta(n - 1), real, imaginary, power },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeBars(data, n - 1, false),
        edges: [],
        description: `Imaginary part of bin ${k} is ${imaginary.toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { ...meta(n - 1), real, imaginary, power },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeBars(data, -1, true),
        edges: [],
        description: `Power at bin ${k} is ${power.toFixed(6)} across ${n} sample(s).`,
        codeLineNumber: 7,
        layout: "array",
        meta: { ...meta(n - 1), real, imaginary, power, done: true },
    };
}

/** The Goertzel algorithm module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A single DFT bin is just the signal correlated with one cosine and one sine. The Goertzel recurrence computes that correlation while streaming: each sample nudges a two-state resonator, and the resonator remembers enough of the past to finish the job. It is like a tuned bell that rings louder when the signal contains its frequency.",
        invariants: [
            "The two states follow the same second-order recurrence for every sample.",
            "The coefficient depends only on the chosen bin and the sample count.",
            "The final power equals the squared magnitude of the complex bin value.",
        ],
        correctness:
            "The recurrence is the impulse response of the resonator with denominator z squared minus 2 cos(angle) z plus 1. After N samples the two states are the last two outputs of that filter. Rotating the newest state by e to the i angle and subtracting the older one cancels the transient factor and leaves exactly the DFT bin, so the real part is previous times cosine minus second previous and the imaginary part is previous times sine. Expanding the squared magnitude gives the usual power formula.",
        complexityRationale:
            "Each sample costs one multiply and two additions, so the loop is O(N) for N samples. Only two state variables are needed, so the working space is O(1); the bars that display the samples use O(N).",
        uses: [
            "DTMF touch-tone detection in telephony",
            "Detecting a single frequency in embedded systems",
            "Streaming tone and musical pitch analysis",
        ],
        references: [
            "Goertzel, An Algorithm for the Evaluation of Finite Trigonometric Series, American Mathematical Monthly 1958",
            "Proakis and Manolakis, Digital Signal Processing, section on the Goertzel algorithm",
        ],
        workedExample:
            "For the four samples 1, 0, -1, 0 and bin k = 1, the angle is pi over 2 and the coefficient is zero. The recurrence gives states 1, 0, -2, 0, so previous is 0 and second previous is -2. The real part is 0 times 0 minus (-2) = 2 and the imaginary part is 0, giving power 4, which matches the direct DFT sum 1 + 1.",
    },
    id: "goertzel-algorithm",
    name: "Goertzel Algorithm",
    category: "numerical-optimization",
    complexity: { time: "O(N)", space: "O(1)" },
    defaultInput: { samples: [1, 2, 3, 4, 3, 2, 1, 0, -1, -2, -3, -4], k: 3 },
    visualType: "array",
    run,
    pseudocode: [
        "read the samples and the target bin k",
        "set angle to two pi k over the sample count and coefficient to twice its cosine",
        "initialize the two previous states to zero",
        "for each sample in order, update the state with the Goertzel recurrence",
        "shift the two states forward",
        "after the loop, compute real as previous times cosine minus second previous",
        "compute imaginary as previous times sine",
        "done: report the power as real squared plus imaginary squared",
    ],
};

export default module;
