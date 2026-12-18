/**
 * quantum-gradient-estimation.ts - Quantum Gradient Estimation (exact small simulator)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Quantum gradient estimation encodes a function into a phase and reads its
 * slope from the frequency of the resulting state. A uniform superposition
 * over N grid points is multiplied by the phase oracle
 * exp(2 pi i N (f(x) - f(x0))), then an inverse quantum Fourier transform is
 * applied. For a locally linear function the amplitudes concentrate at the
 * frequency equal to the derivative, so the most likely outcome estimates the
 * gradient. This is an exact state-vector simulation of the phase-estimation
 * core, not a physical device: it models no noise, shots, or multi-register
 * integer arithmetic.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N^2) for the inverse transform plus O(N) oracle work
 *   Space: O(N) amplitudes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per frequency shows its probability, so the peak is the answer.
 *   - The most likely frequency is highlighted after the transform.
 *   - The final frame reports the estimate and its error against the derivative.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Complex {
    re: number;
    im: number;
}

/** Evaluate an ascending-coefficient polynomial. */
export function evaluatePolynomial(coefficients: number[], x: number): number {
    let result = 0;
    for (let i = coefficients.length - 1; i >= 0; i -= 1)
        result = result * x + (coefficients[i] ?? 0);
    return result;
}

/** Derivative of an ascending-coefficient polynomial at x. */
export function derivative(coefficients: number[], x: number): number {
    let result = 0;
    for (let i = coefficients.length - 1; i >= 1; i -= 1) {
        result = result * x + i * (coefficients[i] ?? 0);
    }
    return result;
}

/** Inverse quantum Fourier transform on a power-of-two register. */
export function inverseQft(amplitudes: Complex[], size: number): Complex[] {
    const scale = 1 / Math.sqrt(size);
    const output: Complex[] = [];
    for (let k = 0; k < size; k += 1) {
        let re = 0;
        let im = 0;
        for (let j = 0; j < size; j += 1) {
            const a = amplitudes[j] ?? { re: 0, im: 0 };
            const angle = (2 * Math.PI * j * k) / size;
            const c = Math.cos(angle);
            const s = Math.sin(angle);
            re += a.re * c + a.im * s;
            im += a.im * c - a.re * s;
        }
        output.push({ re: re * scale, im: im * scale });
    }
    return output;
}

export interface GradientEstimate {
    probabilities: number[];
    phases: number[];
    peak: number;
    estimate: number;
    trueGradient: number;
}

/** Run the phase-oracle plus inverse-QFT pipeline and return the distribution. */
export function estimateGradient(
    coefficients: number[],
    size: number,
    offset: number,
): GradientEstimate {
    const n = Math.max(2, Math.floor(size));
    const base = evaluatePolynomial(coefficients, offset);
    const amplitudes: Complex[] = [];
    const phases: number[] = [];
    for (let j = 0; j < n; j += 1) {
        const delta = evaluatePolynomial(coefficients, j / n + offset) - base;
        const angle = 2 * Math.PI * n * delta;
        phases.push(angle);
        amplitudes.push({ re: Math.cos(angle) / Math.sqrt(n), im: Math.sin(angle) / Math.sqrt(n) });
    }
    const transformed = inverseQft(amplitudes, n);
    const probabilities = transformed.map((value) => value.re * value.re + value.im * value.im);
    let peak = 0;
    for (let k = 1; k < n; k += 1) {
        if ((probabilities[k] ?? 0) > (probabilities[peak] ?? 0)) peak = k;
    }
    const signed = peak > n / 2 ? peak - n : peak;
    return {
        probabilities,
        phases,
        peak,
        estimate: signed / n,
        trueGradient: derivative(coefficients, offset),
    };
}

function makeBars(probabilities: number[], peak: number, highlightAll: boolean): VisualEntity[] {
    return probabilities.map((probability, index) => {
        const state: EntityState =
            index === peak
                ? "sorted"
                : highlightAll
                  ? "comparing"
                  : probability > 1e-9
                    ? "visited"
                    : "idle";
        return {
            id: `frequency-${index}`,
            type: "bar" as const,
            label: probability.toFixed(3),
            value: probability,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { frequency: index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { coefficients?: number[]; size?: number; offset?: number } | null) ?? {};
    const coefficients =
        Array.isArray(task.coefficients) && task.coefficients.length > 1
            ? task.coefficients.slice(0, 16).map((value) => Number(value) || 0)
            : [0, 0.25];
    const requested = Math.max(2, Math.floor(Number(task.size ?? 8)) || 8);
    // The inverse QFT is O(N^2) here, so cap the register at 64 points.
    const size = Math.min(64, 2 ** Math.round(Math.log2(requested)));
    const offset = Number(task.offset ?? 0) || 0;
    const result = estimateGradient(coefficients, size, offset);
    const base = {
        size,
        coefficients,
        offset,
        peak: result.peak,
        estimate: result.estimate,
        trueGradient: result.trueGradient,
        error: Math.abs(result.estimate - result.trueGradient),
    };
    const initial = new Array<number>(size).fill(0);
    initial[0] = 1;
    const uniform = new Array<number>(size).fill(1 / size);

    let step = 0;
    yield {
        stepNumber: step++,
        entities: makeBars(initial, -1, false),
        edges: [],
        description: `Choose a ${size}-point grid and the polynomial with coefficients [${coefficients.join(", ")}], starting at |0>.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...base, stage: "setup", probabilities: initial },
    };
    yield {
        stepNumber: step++,
        entities: makeBars(uniform, -1, true),
        edges: [],
        description: `Prepare the uniform superposition with amplitude one over square root of ${size} at every grid point.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { ...base, stage: "superposition", probabilities: uniform },
    };
    yield {
        stepNumber: step++,
        entities: makeBars(uniform, -1, true),
        edges: [],
        description: `Apply the phase oracle exp(2 pi i times ${size} times the function difference); probabilities are unchanged but phases differ.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { ...base, stage: "phase-oracle", probabilities: uniform, phases: result.phases },
    };
    yield {
        stepNumber: step++,
        entities: makeBars(result.probabilities, result.peak, false),
        edges: [],
        description: `Apply the inverse quantum Fourier transform; the mass concentrates at frequency ${result.peak}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { ...base, stage: "inverse-qft", probabilities: result.probabilities },
    };
    yield {
        stepNumber: step++,
        entities: makeBars(result.probabilities, result.peak, false),
        edges: [],
        description: `Measure the frequency register deterministically as the most likely outcome ${result.peak}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { ...base, stage: "measure", probabilities: result.probabilities },
    };
    yield {
        stepNumber: step++,
        entities: makeBars(result.probabilities, result.peak, false),
        edges: [],
        description: `Interpret frequency ${result.peak} as the signed gradient estimate ${result.estimate.toFixed(4)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { ...base, stage: "estimate", probabilities: result.probabilities },
    };
    yield {
        stepNumber: step,
        entities: makeBars(result.probabilities, result.peak, false),
        edges: [],
        description: `Done: estimate ${result.estimate.toFixed(4)} versus derivative ${result.trueGradient.toFixed(4)}, error ${base.error.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { ...base, stage: "done", probabilities: result.probabilities, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A slope is a rate, and a rate is exactly what a frequency measures. Put the function into the phase of a quantum state so that moving one grid step multiplies the amplitude by a phase proportional to the change in the function. The Fourier transform then turns that steady phase advance into a sharp peak at the frequency equal to the slope. Read the peak and you have the gradient.",
        invariants: [
            "The amplitude vector stays normalized after the oracle and after the inverse transform.",
            "The phase difference between neighboring grid points is proportional to the local change of the function.",
            "A linear function produces a single frequency peak at its slope.",
        ],
        correctness:
            "For a linear function f(x) = g x, the oracle multiplies grid point j by exp(2 pi i g j). The inverse Fourier transform of that geometric sequence is the Dirichlet kernel, which has its unique maximum at k equal to g times N rounded to the nearest integer. Interpreting frequencies above N over 2 as negative recovers signed slopes. The tests compare every output probability with the closed-form Dirichlet kernel and check that the peak is within one grid step of the slope.",
        complexityRationale:
            "The phase oracle touches N amplitudes once, and the naive inverse Fourier transform costs N squared. A hardware implementation replaces it with a log-squared circuit and needs repeated shots, but this exact simulator computes the probabilities directly in O(N^2) time and O(N) space.",
        uses: [
            "Estimating gradients of black-box functions on quantum hardware",
            "Subroutines in quantum optimization and machine learning",
            "Teaching phase kickback and frequency estimation together",
        ],
        references: [
            "Jordan, Fast Quantum Algorithm for Numerical Gradient Estimation, 2005",
            "Gilyen, Arunachalam, and Wiebe, Optimizing Quantum Optimization Algorithms via Faster Quantum Gradient Computation, 2019",
            "Nielsen and Chuang, Quantum Computation and Quantum Information, Chapter 5",
        ],
        workedExample:
            "With eight grid points and f(x) = 0.25 x, the oracle adds phases 0, 90, 180, and 270 degrees repeating every four points. The inverse transform peaks at frequency two, and two over eight is 0.25, the exact slope.",
    },
    id: "quantum-gradient-estimation",
    name: "Quantum Gradient Estimation",
    category: "quantum",
    complexity: { time: "O(N^2)", space: "O(N)" },
    defaultInput: { coefficients: [0, 0.25], size: 8, offset: 0 },
    visualType: "array",
    run,
    pseudocode: [
        "choose the grid size N and the function f",
        "prepare a uniform superposition over the grid points",
        "apply the phase oracle encoding N times the function difference",
        "apply the inverse quantum Fourier transform",
        "measure the frequency register",
        "take the most likely frequency as the gradient estimate",
        "done: report the estimate and its error",
    ],
};

export default module;
