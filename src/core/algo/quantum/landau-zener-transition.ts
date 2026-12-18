/**
 * landau-zener-transition.ts - Landau-Zener Transition
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two quantum levels with energies that cross linearly in time repel each
 * other through a coupling. Sweeping through the crossing slowly lets the
 * system follow the adiabatic eigenstate and flip its diabatic character;
 * sweeping quickly leaves it in its original diabatic state. The exact
 * asymptotic probability of staying diabatic is exp(-pi * coupling^2 /
 * (2 * sweep rate)). This module integrates the two-level Schrodinger equation
 * with the exact propagator of each short time slice and compares the result
 * with that formula.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps) for a fixed step size
 *   Space: O(1) for the two complex amplitudes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Two bars show the probabilities of the diabatic states.
 *   - A third bar shows the instantaneous energy gap.
 *   - meta carries time, probabilities, gap, and the closed-form prediction.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Complex {
    re: number;
    im: number;
}

interface LandauInput {
    coupling?: number;
    sweepRate?: number;
    halfWidth?: number;
    steps?: number;
    sampleEvery?: number;
}

function cmul(a: Complex, b: Complex): Complex {
    return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re };
}

function cadd(a: Complex, b: Complex): Complex {
    return { re: a.re + b.re, im: a.im + b.im };
}

function makeBars(p0: number, p1: number, gap: number, active: string): VisualEntity[] {
    const bar = (id: string, label: string, value: number, state: EntityState): VisualEntity => ({
        id,
        type: "bar",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { id, value },
    });
    return [
        bar("p0", `P(stay)=${p0.toFixed(3)}`, p0, active === "p0" ? "comparing" : "visited"),
        bar("p1", `P(flip)=${p1.toFixed(3)}`, p1, active === "p1" ? "comparing" : "visited"),
        bar("gap", `gap=${gap.toFixed(3)}`, gap, "highlight"),
    ];
}

/** The Landau-Zener generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as LandauInput | null) ?? {};
    const coupling = typeof task.coupling === "number" && task.coupling > 0 ? task.coupling : 0.8;
    const sweepRate =
        typeof task.sweepRate === "number" && task.sweepRate > 0 ? task.sweepRate : 0.8;
    const halfWidth =
        typeof task.halfWidth === "number" && task.halfWidth > 0 ? task.halfWidth : 15;
    const steps = Number.isFinite(task.steps)
        ? Math.min(2000, Math.max(20, Math.floor(Number(task.steps))))
        : 300;
    const sampleEvery = Number.isFinite(task.sampleEvery)
        ? Math.max(1, Math.floor(Number(task.sampleEvery)))
        : 12;
    const dt = (2 * halfWidth) / steps;
    const predicted = Math.exp((-Math.PI * coupling * coupling) / (2 * sweepRate));

    let amplitude0: Complex;
    let amplitude1: Complex;
    {
        const energy = (-sweepRate * halfWidth) / 2;
        const gapHalf = coupling / 2;
        const r = Math.hypot(energy, gapHalf);
        const vector = [gapHalf, -(energy + r)];
        const length = Math.hypot(vector[0] ?? 0, vector[1] ?? 0) || 1;
        amplitude0 = { re: (vector[0] ?? 0) / length, im: 0 };
        amplitude1 = { re: (vector[1] ?? 0) / length, im: 0 };
    }
    let step = 0;

    const gapAt = (t: number) => Math.hypot(sweepRate * t, coupling);

    const emit = (
        description: string,
        codeLine: number,
        t: number,
        active: string,
    ): VisualFrame => {
        const p0 = amplitude0.re * amplitude0.re + amplitude0.im * amplitude0.im;
        const p1 = amplitude1.re * amplitude1.re + amplitude1.im * amplitude1.im;
        const gap = gapAt(t);
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(p0, p1, gap, active),
            edges: [],
            description,
            codeLineNumber: codeLine,
            layout: "array",
            meta: {
                t,
                p0,
                p1,
                norm: p0 + p1,
                gap,
                predicted,
                simulated: p0,
                coupling,
                sweepRate,
                steps,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Set diabatic energies crossing at rate ${sweepRate} with coupling ${coupling}.`,
        0,
        -halfWidth,
        "p0",
    );
    yield emit(
        "Initialize the state in the lower energy eigenstate far in the past.",
        1,
        -halfWidth,
        "p0",
    );

    let crossed = false;
    for (let k = 0; k < steps; k += 1) {
        const t = -halfWidth + (k + 0.5) * dt;
        const energy = (sweepRate * t) / 2;
        const gapHalf = coupling / 2;
        const r = Math.hypot(energy, gapHalf);
        const cos = Math.cos(r * dt);
        const sin = Math.sin(r * dt);
        const er = r > 1e-12 ? energy / r : 0;
        const cr = r > 1e-12 ? gapHalf / r : 1;
        const u00: Complex = { re: cos, im: -sin * er };
        const u01: Complex = { re: 0, im: -sin * cr };
        const u11: Complex = { re: cos, im: sin * er };
        const next0 = cadd(cmul(u00, amplitude0), cmul(u01, amplitude1));
        const next1 = cadd(cmul(u01, amplitude0), cmul(u11, amplitude1));
        amplitude0 = next0;
        amplitude1 = next1;

        const sampled = k % sampleEvery === 0 || k === steps - 1;
        if (sampled) {
            const time = -halfWidth + (k + 1) * dt;
            const p0 = amplitude0.re * amplitude0.re + amplitude0.im * amplitude0.im;
            if (!crossed && time >= 0) {
                crossed = true;
                yield emit(
                    `At the crossing the gap ${coupling.toFixed(3)} sets how strongly the levels repel.`,
                    3,
                    time,
                    p0 > 0.5 ? "p0" : "p1",
                );
            } else {
                yield emit(
                    `Evolve to t=${time.toFixed(2)}: P(stay)=${p0.toFixed(4)}.`,
                    2,
                    time,
                    p0 > 0.5 ? "p0" : "p1",
                );
            }
        }
    }

    const final0 = amplitude0.re * amplitude0.re + amplitude0.im * amplitude0.im;
    const final1 = amplitude1.re * amplitude1.re + amplitude1.im * amplitude1.im;
    yield emit(
        `Track the probability of remaining in the original diabatic state: ${final0.toFixed(4)}.`,
        4,
        halfWidth,
        "p0",
    );
    yield emit(
        `Compare with the Landau-Zener formula exp(-pi k^2 / (2 a)) = ${predicted.toFixed(4)}.`,
        5,
        halfWidth,
        "p0",
    );
    yield emit(
        "A fast sweep stays diabatic near one and a slow sweep follows the adiabatic branch near zero.",
        6,
        halfWidth,
        final0 > 0.5 ? "p0" : "p1",
    );
    yield emit(
        `Done: simulated ${final0.toFixed(4)}, predicted ${predicted.toFixed(4)}, norm ${(final0 + final1).toFixed(6)}.`,
        7,
        halfWidth,
        "p0",
    );
}

/** The Landau-Zener module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine two energy levels approaching each other linearly. Where they would cross, a coupling makes them repel and open a gap. Whether the system hops across that gap depends on how long it spends near it: a slow passage gives it time to follow the curved adiabatic branch, while a fast passage leaves it on its straight diabatic track. The competition is between the gap size and the sweep speed.",
        invariants: [
            "The total probability of the two diabatic states stays equal to one.",
            "The instantaneous gap is the hypotenuse of the diabatic separation and the coupling.",
            "The transition probability is monotone in the ratio of coupling squared to sweep rate.",
        ],
        correctness:
            "The state evolves under a Hermitian two-level Hamiltonian, and each short slice uses the exact matrix exponential of that constant Hamiltonian, so the propagation is unitary at every step. In the asymptotic limit the transition probability is known exactly from the Landau-Zener formula, which follows from solving the parabolic-cylinder equation for the coupled differential equations. The numerical integration approaches that closed form as the step size shrinks and the time window grows.",
        complexityRationale:
            "Each time slice applies a fixed-size 2 by 2 complex matrix, so the cost is linear in the number of steps and the state needs only four real numbers. Sampling frames adds no asymptotic cost.",
        uses: [
            "Modeling avoided crossings in molecular and solid-state physics",
            "Analyzing adiabatic state preparation and annealing schedules",
            "Studying qubit readout and control where levels sweep through resonance",
        ],
        references: [
            "Landau, Zur Theorie der Energieübertragung, 1932",
            "Zener, Non-Adiabatic Crossing of Energy Levels, 1932",
            "Griffiths, Introduction to Quantum Mechanics, time-dependent perturbation chapter",
        ],
        workedExample:
            "With coupling 0.8 and sweep 0.8 the formula gives exp(-pi * 0.64 / 1.6) = 0.285. The simulated probability after sweeping from t = -15 to 15 with 300 steps lands within a few thousandths of that value, and the norm stays at one throughout.",
    },
    id: "landau-zener-transition",
    name: "Landau-Zener Transition",
    category: "quantum",
    complexity: { time: "O(steps)", space: "O(1)" },
    defaultInput: { coupling: 0.8, sweepRate: 0.8, halfWidth: 15, steps: 300, sampleEvery: 12 },
    visualType: "array",
    run,
    pseudocode: [
        "set up diabatic energies that cross linearly and a coupling gap",
        "initialize the state in the lower energy eigenstate far in the past",
        "step time forward and evolve the amplitudes by the Hamiltonian",
        "at the crossing the gap sets how strongly the levels repel",
        "track the probability of remaining in the original diabatic state",
        "compare the final probability with the Landau-Zener formula",
        "a fast sweep stays diabatic and a slow sweep follows adiabatically",
        "done: report the simulated and predicted probabilities",
    ],
};

export default module;
