/**
 * rabi-oscillation.ts - Driven Two-Level Qubit (Rabi Oscillation)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A qubit starting in |0> is driven by a classical field of strength Omega
 * while detuned from resonance by Delta. The Hamiltonian is
 * H = (Omega/2) sigma_x + (Delta/2) sigma_z. The state rotates about the
 * effective field at the generalized Rabi frequency
 * Omega_eff = sqrt(Omega^2 + Delta^2), so the excited-state probability is
 * (Omega^2 / Omega_eff^2) sin^2(Omega_eff t / 2). On resonance the population
 * sloshes fully between the two levels; detuning reduces the amplitude and
 * speeds up the oscillation.
 *
 * ---------------------------------------------------------------------------
 * Scope of the model
 * ---------------------------------------------------------------------------
 * This is an exact closed-system simulation with hbar = 1. It applies the
 * exact time-evolution operator for each slice, not a Trotter approximation.
 * It does not model relaxation, dephasing, drive noise, or finite pulse rise
 * times.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps) for constant-size two-amplitude updates
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Two bars show the probability of |0> and |1> after every slice.
 *   - meta tracks time, the effective frequency, and the closed-form value.
 *   - The final frame compares the simulation with the analytic formula.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Complex {
    re: number;
    im: number;
}

const c = (re: number, im = 0): Complex => ({ re, im });
const add = (a: Complex, b: Complex): Complex => c(a.re + b.re, a.im + b.im);
const scale = (a: Complex, s: number): Complex => c(a.re * s, a.im * s);
const mul = (a: Complex, b: Complex): Complex =>
    c(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re);
const abs2 = (a: Complex): number => a.re * a.re + a.im * a.im;

function makeBars(p0: number, p1: number, done: boolean): VisualEntity[] {
    const values: Array<{ label: string; value: number; state: EntityState }> = [
        { label: `|0> ${p0.toFixed(4)}`, value: p0, state: done ? "sorted" : "comparing" },
        { label: `|1> ${p1.toFixed(4)}`, value: p1, state: done ? "sorted" : "active" },
    ];
    return values.map((item, index) => ({
        id: `level-${index}`,
        type: "bar" as const,
        label: item.label,
        value: item.value,
        state: item.state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { level: index, probability: item.value },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            omega?: number;
            detuning?: number;
            duration?: number;
            steps?: number;
        } | null) ?? {};
    const omega =
        Number.isFinite(task.omega) && (task.omega as number) > 0 ? (task.omega as number) : 1;
    const detuning = Number.isFinite(task.detuning) ? (task.detuning as number) : 0.4;
    const duration =
        Number.isFinite(task.duration) && (task.duration as number) > 0
            ? (task.duration as number)
            : 2 * Math.PI;
    const steps = Math.max(1, Math.min(60, Math.floor(Number(task.steps ?? 16)) || 16));

    const effective = Math.hypot(omega, detuning);
    const dt = duration / steps;
    const nz = effective > 0 ? detuning / effective : 0;
    const nx = effective > 0 ? omega / effective : 1;

    let a0 = c(1, 0);
    let a1 = c(0, 0);

    const closedForm = (time: number): number => {
        const amplitude = effective > 0 ? (omega * omega) / (effective * effective) : 0;
        return amplitude * Math.sin((effective * time) / 2) ** 2;
    };

    const meta = (slice: number, time: number, extra: Record<string, number | boolean> = {}) => ({
        omega,
        detuning,
        duration,
        steps,
        slice,
        time,
        effectiveFrequency: effective,
        p0: abs2(a0),
        p1: abs2(a1),
        closedForm: closedForm(time),
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(1, 0, false),
        edges: [],
        description: `Start in |0> with drive strength ${omega.toFixed(3)} and detuning ${detuning.toFixed(3)}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta(0, 0),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(1, 0, false),
        edges: [],
        description: `Effective Rabi frequency is sqrt(omega^2 + delta^2) = ${effective.toFixed(4)}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: meta(0, 0),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(1, 0, false),
        edges: [],
        description: `Split the duration ${duration.toFixed(4)} into ${steps} slices of dt = ${dt.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: meta(0, 0, { dt }),
    };
    step += 1;

    const phi = (effective * dt) / 2;
    yield {
        stepNumber: step,
        entities: makeBars(1, 0, false),
        edges: [],
        description: `Each slice rotates by phi = Omega_eff * dt / 2 = ${phi.toFixed(5)} radians about the effective field.`,
        codeLineNumber: 3,
        layout: "array",
        meta: meta(0, 0, { phi }),
    };
    step += 1;

    const cos = Math.cos(phi);
    const sin = Math.sin(phi);
    for (let slice = 1; slice <= steps; slice += 1) {
        const next0 = add(scale(a0, cos), mul(c(0, -sin), add(scale(a0, nz), scale(a1, nx))));
        const next1 = add(scale(a1, cos), mul(c(0, -sin), add(scale(a0, nx), scale(a1, -nz))));
        const normalizer = Math.sqrt(abs2(next0) + abs2(next1));
        a0 = normalizer > 0 ? scale(next0, 1 / normalizer) : next0;
        a1 = normalizer > 0 ? scale(next1, 1 / normalizer) : next1;
        const time = slice * dt;

        yield {
            stepNumber: step,
            entities: makeBars(abs2(a0), abs2(a1), false),
            edges: [],
            description: `Slice ${slice}: apply the rotation, giving amplitudes (${a0.re.toFixed(3)}, ${a0.im.toFixed(3)}) and (${a1.re.toFixed(3)}, ${a1.im.toFixed(3)}).`,
            codeLineNumber: 4,
            layout: "array",
            meta: meta(slice, time),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(abs2(a0), abs2(a1), false),
            edges: [],
            description: `Slice ${slice}: excited probability |a1|^2 = ${abs2(a1).toFixed(5)} versus closed form ${closedForm(time).toFixed(5)}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: meta(slice, time),
        };
        step += 1;
    }

    const p1 = abs2(a1);
    yield {
        stepNumber: step,
        entities: makeBars(abs2(a0), p1, true),
        edges: [],
        description: `After ${steps} slices the excited probability is ${p1.toFixed(6)} and the closed form is ${closedForm(duration).toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: meta(steps, duration, { done: true, error: Math.abs(p1 - closedForm(duration)) }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A qubit is a spin in a magnetic field. A drive tips it away from its starting axis, but a detuning tilts the axis it rotates around. The combined field sets both how fast the state precesses and how much of the population can ever reach the other level. On resonance the state rolls all the way over; off resonance it wobbles but never fully leaves the starting level.",
        invariants: [
            "The two probabilities always sum to one because each slice is unitary.",
            "The oscillation frequency is the effective Rabi frequency sqrt(Omega^2 + Delta^2).",
            "The peak excited probability is Omega^2 / (Omega^2 + Delta^2).",
        ],
        correctness:
            "The Hamiltonian is (Omega_eff / 2) times n dot sigma with unit vector n proportional to (Omega, 0, Delta). Since (n dot sigma)^2 is the identity, the exponential series collapses to cos(Omega_eff t / 2) I minus i sin(Omega_eff t / 2) n dot sigma. Applying that operator to |0> gives an amplitude on |1> equal to -i (Omega / Omega_eff) sin(Omega_eff t / 2), whose squared magnitude is the stated closed form. Multiplying the exact slice operators composes the exact evolution for the total time, and renormalization only removes floating-point drift.",
        complexityRationale:
            "Each slice touches two complex amplitudes with a constant number of arithmetic operations, so the work is linear in the number of slices. Only the two amplitudes and a handful of scalars are stored, so space is constant.",
        uses: [
            "Calibrating pi and pi/2 pulses on superconducting and trapped-ion qubits",
            "Measuring coherence times in Ramsey and spin-echo experiments",
            "Teaching the rotating-wave approximation and resonance",
        ],
        references: [
            "Rabi, On the process of space quantization, 1937",
            "Nielsen and Chuang, Quantum Computation and Quantum Information (2010), Section 7.7",
            "Sakurai, Modern Quantum Mechanics, Chapter 5",
        ],
        workedExample:
            "With Omega = 1, Delta = 0, and a total time of pi, the effective frequency is 1 and the excited probability is sin^2(pi/2) = 1: a complete pi pulse flips the qubit. Adding Delta = 1 lowers the peak to 1/2 and shortens the period to 2 pi / sqrt(2), so the qubit oscillates faster but never fully flips.",
    },
    id: "rabi-oscillation",
    name: "Rabi Oscillation",
    category: "quantum",
    complexity: { time: "O(steps)", space: "O(1)" },
    defaultInput: { omega: 1, detuning: 0.4, duration: 2 * Math.PI, steps: 16 },
    visualType: "array",
    run,
    pseudocode: [
        "start in the ground state with drive strength omega and detuning delta",
        "compute the effective Rabi frequency sqrt(omega^2 + delta^2)",
        "split the total duration into equal time slices dt",
        "for each slice build the rotation angle phi = effectiveFrequency * dt / 2",
        "apply cos(phi) I - i sin(phi) n·sigma to the two amplitudes",
        "compute the excited-state probability |a1|^2 and record the time",
        "done: compare with omega^2 / effectiveFrequency^2 * sin^2(effectiveFrequency * T / 2)",
    ],
};

export default module;
