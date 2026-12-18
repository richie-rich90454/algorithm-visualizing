/**
 * quantum-imaginary-time-evolution.ts - Imaginary-Time Evolution
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Imaginary-time evolution replaces the real time t in e^{-iHt} by -i*tau,
 * giving the non-unitary operator e^{-tau H}. Applied repeatedly to any state
 * with nonzero ground-state overlap and renormalized, it suppresses every
 * excited component faster than the ground state, converging to the ground
 * state. This is the mathematical engine behind diffusion Monte Carlo and many
 * variational methods. The demo uses a two-qubit transverse-field Ising
 * Hamiltonian and applies e^{-tau H} by a truncated Taylor series.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * terms * 2^q) for q qubits
 *   Space: O(2^q) for the state vector
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per computational basis state shows its amplitude.
 *   - The energy estimate drops toward the ground energy each step.
 *   - The final frame marks the dominant basis component in green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const STATES = ["|00>", "|01>", "|10>", "|11>"];

function clampInt(value: unknown, lo: number, hi: number, fallback: number): number {
    const n = Math.floor(Number(value));
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, n));
}

/** H v for H = -Z0 Z1 - h (X0 + X1). */
function applyH(v: number[], h: number): number[] {
    return v.map((x, i) => {
        const b0 = i & 1;
        const b1 = (i >> 1) & 1;
        const zz = b0 === b1 ? 1 : -1;
        return -zz * x - h * v[i ^ 1]! - h * v[i ^ 2]!;
    });
}

/** exp(-tau H) v by a truncated Taylor series. */
function expmApply(v: number[], tau: number, h: number, terms: number): number[] {
    let term = [...v];
    const out = [...v];
    let coeff = 1;
    for (let k = 1; k <= terms; k += 1) {
        term = applyH(term, h);
        coeff *= -tau / k;
        for (let i = 0; i < out.length; i += 1) out[i] += coeff * term[i]!;
    }
    return out;
}

function energy(v: number[], h: number): number {
    const Hv = applyH(v, h);
    const num = v.reduce((sum, x, i) => sum + x * Hv[i]!, 0);
    const den = v.reduce((sum, x) => sum + x * x, 0);
    return den === 0 ? 0 : num / den;
}

function makeBars(amplitudes: number[], best: number, final: boolean): VisualEntity[] {
    return amplitudes.map((amp, i) => {
        const state: EntityState = final
            ? "sorted"
            : i === best
              ? "active"
              : amp === 0
                ? "idle"
                : "comparing";
        return {
            id: `bar-${i}`,
            type: "bar" as const,
            label: `${STATES[i]} ${amp.toFixed(4)}`,
            value: amp,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: i, basis: STATES[i]!, probability: amp * amp },
        };
    });
}

/** Imaginary-time evolution toward the ground state. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { steps?: number; tau?: number; field?: number; start?: number } | null) ?? {};
    const steps = clampInt(task.steps ?? 12, 1, 30, 12);
    const tau = Math.max(0.05, Math.min(1, Number(task.tau ?? 0.5)));
    const h = Math.max(0.1, Math.min(2, Number(task.field ?? 1)));
    const start = task.start === 0 ? 0 : 3;

    let v = [0, 0, 0, 0];
    v[start] = 1;
    const norm = () => Math.sqrt(v.reduce((s, x) => s + x * x, 0));
    const bestIndex = () =>
        v.reduce((best, x, i) => (Math.abs(x) > Math.abs(v[best]!) ? i : best), 0);

    let step = 0;
    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean | number[]>,
        final = false,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(v, bestIndex(), final),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                steps,
                tau,
                field: h,
                amplitudes: v.slice(),
                probabilities: v.map((x) => x * x),
                energy: energy(v, h),
                ...meta,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(`Start in the basis state ${STATES[start]}.`, 0, { phase: "init" });
    yield emit("Hamiltonian H = -Z0 Z1 - h (X0 + X1) on two qubits.", 1, { phase: "hamiltonian" });

    let previous = energy(v, h);
    let shownTaylor = false;
    let shownNorm = false;
    for (let k = 0; k < steps; k += 1) {
        const raw = expmApply(v, tau, h, 24);
        v = raw;
        if (!shownTaylor) {
            yield emit(
                `Taylor series applies exp(-tau H) with tau = ${tau}; the vector is no longer normalized.`,
                2,
                { iteration: k + 1 },
            );
            shownTaylor = true;
        }
        const len = norm();
        v = v.map((x) => x / len);
        if (!shownNorm) {
            yield emit(`Divide by the norm ${len.toFixed(4)} so the probabilities sum to one.`, 3, {
                iteration: k + 1,
            });
            shownNorm = true;
        }
        const e = energy(v, h);
        yield emit(
            `Step ${k + 1}: energy <H> = ${e.toFixed(5)} (change ${(e - previous).toExponential(2)}); dominant weight ${STATES[bestIndex()]}.`,
            4,
            { iteration: k + 1, energyChange: e - previous },
        );
        previous = e;
    }

    yield emit(
        `Converged ground energy ${energy(v, h).toFixed(5)}; the state is dominated by ${STATES[bestIndex()]}.`,
        5,
        { phase: "done", groundEnergy: energy(v, h) },
        true,
    );
}

const module: AlgorithmModule = {
    id: "quantum-imaginary-time-evolution",
    name: "Imaginary-Time Evolution",
    category: "quantum",
    complexity: { time: "O(steps·terms·2^q)", space: "O(2^q)" },
    defaultInput: { steps: 12, tau: 0.5, field: 1, start: 3 },
    visualType: "array",
    run,
    education: {
        intuition:
            "Real-time evolution rotates phases and never changes probabilities of energy eigenstates. Imaginary time replaces the rotation by exponential damping: each energy eigencomponent shrinks like e^{-tau E}. The lowest energy shrinks slowest, so after renormalizing, everything else fades and the ground state remains.",
        invariants: [
            "The normalized vector stays a unit vector after each step.",
            "The energy expectation is non-increasing under exact imaginary-time evolution.",
            "The overlap with the ground state grows relative to every excited state.",
        ],
        correctness:
            "Write the state in the energy eigenbasis: v = sum c_j phi_j. One step gives sum c_j e^{-tau E_j} phi_j, and after normalization the ratios between components scale by e^{-tau (E_j - E_0)} for the lowest energy E_0. Each excited ratio shrinks whenever the gap is positive, so the ground component dominates in the limit. The truncated Taylor series approximates the exponential to high accuracy for small tau.",
        complexityRationale:
            "Each matrix-vector product with H costs O(2^q) because H is sparse with a constant number of terms per basis state; a Taylor step uses a fixed number of products. Storing the state vector is O(2^q).",
        uses: [
            "Diffusion Monte Carlo for electronic structure",
            "Ground-state preparation on quantum computers",
            "Filtering low-frequency modes in spectral methods",
        ],
        references: [
            "Motta et al., Determining eigenstates and thermal states on a quantum computer using quantum imaginary time evolution, Nature Physics, 2020",
            "Foulkes et al., Quantum Monte Carlo simulations of solids, Reviews of Modern Physics, 2001",
        ],
        workedExample:
            "For a single qubit with H = -X and start |0>, the state is (cos tau, -sin tau) after one step up to normalization. The energy falls from 0 toward -1, and the state rotates in the real plane toward the +1 eigenvector of X.",
    },
    pseudocode: [
        "start from a chosen basis state vector",
        "build the Hamiltonian H = -Z0 Z1 - h (X0 + X1)",
        "apply exp(-tau H) by a truncated Taylor series",
        "normalize the vector so the probabilities sum to one",
        "estimate the energy <H> after each step",
        "done: report the converged ground energy",
    ],
};

export default module;
