/**
 * ramsey-interferometry.ts - Ramsey Interference Sequence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Ramsey interferometry is the workhorse of atomic clocks and qubit readout.
 * A first half-pi pulse puts the qubit in an equal superposition, the state
 * then precesses freely for a time that imprints a relative phase phi, and a
 * second half-pi pulse converts that phase into a population difference.
 * Measuring the ground-state population gives P(0) = cos^2(phi / 2), the
 * interference fringe from which phi is estimated. This module simulates the
 * ideal sequence with complex amplitudes and sweeps phi to draw the fringe.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(sweep) for sweep phase samples, O(1) per sample
 *   Space: O(1) for the two amplitudes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Two bars show the ground and excited populations.
 *   - The stage that produced the frame is yellow; the fringe samples are blue.
 *   - The metadata carries the amplitudes and the phase.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Complex {
    re: number;
    im: number;
}

const SQRT_HALF = Math.SQRT1_2;

function add(a: Complex, b: Complex): Complex {
    return { re: a.re + b.re, im: a.im + b.im };
}

function subtract(a: Complex, b: Complex): Complex {
    return { re: a.re - b.re, im: a.im - b.im };
}

function scale(a: Complex, factor: number): Complex {
    return { re: a.re * factor, im: a.im * factor };
}

/** Apply the half-pi pulse, the real Hadamard matrix. */
function pulse(state: Complex[]): Complex[] {
    const zero = state[0] ?? { re: 0, im: 0 };
    const one = state[1] ?? { re: 0, im: 0 };
    return [scale(add(zero, one), SQRT_HALF), scale(subtract(zero, one), SQRT_HALF)];
}

/** Multiply the excited amplitude by e^{i phi}. */
function phase(state: Complex[], phi: number): Complex[] {
    const one = state[1] ?? { re: 0, im: 0 };
    const cosine = Math.cos(phi);
    const sine = Math.sin(phi);
    return [
        state[0] ?? { re: 0, im: 0 },
        { re: one.re * cosine - one.im * sine, im: one.re * sine + one.im * cosine },
    ];
}

/** Measurement probabilities of the two basis states. */
function probabilities(state: Complex[]): number[] {
    return state.map((amplitude) => amplitude.re * amplitude.re + amplitude.im * amplitude.im);
}

/** Bars for the two populations. */
function makeBars(state: Complex[], stateName: EntityState): VisualEntity[] {
    const probs = probabilities(state);
    return [0, 1].map((index) => ({
        id: `population-${index}`,
        type: "bar" as const,
        label: (probs[index] ?? 0).toFixed(4),
        value: probs[index] ?? 0,
        state: stateName,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: {
            basis: index,
            probability: probs[index] ?? 0,
            amplitudeRe: state[index]?.re ?? 0,
            amplitudeIm: state[index]?.im ?? 0,
        },
    }));
}

/** The Ramsey interferometry generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { phi?: number; sweep?: number } | null) ?? {};
    const phi = Number.isFinite(Number(task.phi)) ? Number(task.phi) : Math.PI / 3;
    const sweep = Math.max(2, Math.min(24, Math.floor(Number(task.sweep ?? 8)) || 8));

    let state: Complex[] = [
        { re: 1, im: 0 },
        { re: 0, im: 0 },
    ];
    let step = 0;
    const frame = (
        stateName: EntityState,
        description: string,
        line: number,
        extra: Record<string, unknown> = {},
    ) => ({
        stepNumber: step,
        entities: makeBars(state, stateName),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array" as const,
        meta: {
            phi,
            sweep,
            probabilities: probabilities(state),
            amplitudes: state.map((a) => [a.re, a.im]),
            ...extra,
        },
    });

    yield frame("idle", "The qubit starts in the ground state.", 0, { stage: "prepare" });
    step += 1;

    state = pulse(state);
    yield frame("comparing", "The first half-pi pulse creates an equal superposition.", 1, {
        stage: "pulse-one",
    });
    step += 1;

    state = phase(state, phi);
    yield frame(
        "pivot",
        `Free evolution imprints a relative phase of ${phi.toFixed(4)} radians.`,
        2,
        { stage: "phase" },
    );
    step += 1;

    state = pulse(state);
    yield frame("active", "The second half-pi pulse mixes the amplitudes.", 3, {
        stage: "pulse-two",
    });
    step += 1;

    yield frame("sorted", "Measurement projects onto the two basis states.", 4, {
        stage: "measure",
    });
    step += 1;

    const fringes: number[] = [];
    for (let k = 0; k < sweep; k += 1) {
        const samplePhi = (2 * Math.PI * k) / sweep;
        const sample = pulse(
            phase(
                pulse([
                    { re: 1, im: 0 },
                    { re: 0, im: 0 },
                ]),
                samplePhi,
            ),
        );
        const probs = probabilities(sample);
        fringes.push(probs[0] ?? 0);
        yield {
            stepNumber: step,
            entities: makeBars(sample, "comparing"),
            edges: [],
            description: `Fringe sample phi = ${samplePhi.toFixed(4)}: ground population ${(probs[0] ?? 0).toFixed(4)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: {
                phi: samplePhi,
                sweep,
                probabilities: probs,
                amplitudes: sample.map((a) => [a.re, a.im]),
                stage: "sweep",
            },
        };
        step += 1;
    }

    const low = Math.min(...fringes);
    const high = Math.max(...fringes);
    const visibility = high + low === 0 ? 0 : (high - low) / (high + low);
    yield {
        stepNumber: step,
        entities: makeBars(state, "sorted"),
        edges: [],
        description: `Done: the fringe ranges from ${low.toFixed(4)} to ${high.toFixed(4)} with visibility ${visibility.toFixed(4)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: {
            phi,
            sweep,
            probabilities: probabilities(state),
            amplitudes: state.map((a) => [a.re, a.im]),
            fringeLow: low,
            fringeHigh: high,
            visibility,
            stage: "done",
        },
    };
}

/** The Ramsey interferometry module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Two half-pi pulses with free precession between them turn an invisible phase into a visible population difference. The first pulse hides the qubit in a superposition of both paths, the phase shifts one path relative to the other, and the second pulse recombines them so the paths interfere. Sweeping the phase traces a cosine-squared fringe.",
        invariants: [
            "The squared amplitudes sum to one after every gate.",
            "The half-pi pulse is unitary, so it preserves the norm.",
            "Between the pulses only the relative phase changes, not the populations.",
        ],
        correctness:
            "Start from |0>. The first pulse gives (|0> + |1>) / sqrt(2). Free evolution multiplies the |1> amplitude by e^{i phi}. The second pulse maps amplitudes (a, b) to ((a + b)/sqrt(2), (a - b)/sqrt(2)). With a = 1/sqrt(2) and b = e^{i phi}/sqrt(2) this gives P(0) = |1 + e^{i phi}|^2 / 4 = cos^2(phi/2) and P(1) = sin^2(phi/2), which are exactly the observed populations.",
        complexityRationale:
            "Each pulse and phase operation touches two complex numbers with constant work. Sweeping s phase values repeats that constant work s times and stores only the current amplitudes.",
        uses: [
            "Atomic clock interrogation",
            "Qubit coherence and dephasing measurements",
            "Precision magnetometry and phase estimation",
        ],
        references: [
            "Ramsey, A Molecular Beam Resonance Method with Separated Oscillating Fields, Physical Review, 1950",
            "Nielsen and Chuang, Quantum Computation and Quantum Information, Chapter 7",
        ],
        workedExample:
            "With phi = pi/3 the populations are cos^2(pi/6) = 0.75 in the ground state and 0.25 excited. At phi = pi the ground population is zero, and at phi = 0 it is one, which is the full fringe.",
    },
    id: "ramsey-interferometry",
    name: "Ramsey Interferometry",
    category: "quantum",
    complexity: { time: "O(sweep)", space: "O(1)" },
    defaultInput: { phi: Math.PI / 3, sweep: 8 },
    visualType: "array",
    run,
    pseudocode: [
        "prepare the qubit in state zero",
        "apply the first half-pi pulse to create a superposition",
        "let the state accumulate a relative phase phi",
        "apply the second half-pi pulse to mix the amplitudes",
        "measure the probabilities of zero and one",
        "repeat over a range of phi to trace the interference fringe",
        "done: report the fringe and its visibility",
    ],
};

export default module;
