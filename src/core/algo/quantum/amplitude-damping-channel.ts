/**
 * amplitude-damping-channel.ts - Single-Qubit Amplitude Damping Channel
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Amplitude damping models energy loss, such as a qubit decaying from its
 * excited state to the ground state or a photon leaking out of a cavity. It is
 * a completely positive trace-preserving map with two Kraus operators: K0
 * leaves the ground state alone and shrinks the excited amplitude by the decay
 * factor, while K1 moves the excited population into the ground state with
 * probability gamma. On a density matrix rho it acts as K0 rho K0-dagger plus
 * K1 rho K1-dagger, so populations and coherence both shrink toward |0>.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(applications) for a single qubit
 *   Space: O(1) for the two-by-two density matrix
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show rho00, rho11, the coherence, and the purity.
 *   - The excited population bar turns yellow as it is damped.
 *   - The final frame reports the asymptotic state.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    gamma?: number;
    applications?: number;
    excited?: number;
    coherence?: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const gamma =
        Number.isFinite(task.gamma) && Number(task.gamma) > 0 && Number(task.gamma) <= 1
            ? Number(task.gamma)
            : 0.2;
    const applications = Math.max(1, Math.min(30, Math.floor(Number(task.applications ?? 6)) || 6));
    let q =
        Number.isFinite(task.excited) && Number(task.excited) >= 0 && Number(task.excited) <= 1
            ? Number(task.excited)
            : 0.5;
    let p = 1 - q;
    let c = Number.isFinite(task.coherence) ? Number(task.coherence) : 0.5;
    c = Math.max(-Math.sqrt(p * q), Math.min(Math.sqrt(p * q), c));

    const purity = (): number => p * p + q * q + 2 * c * c;

    const entities = (state: EntityState = "idle"): VisualEntity[] => {
        const values = [p, q, c, purity()];
        const labels = ["rho00", "rho11", "coherence", "purity"];
        return values.map((value, index) => ({
            id: `bar-${index}`,
            type: "bar" as const,
            label: `${labels[index]}=${value.toFixed(5)}`,
            value,
            state: index === 1 && state === "idle" ? "comparing" : state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, role: labels[index] ?? "" },
        }));
    };

    const meta = (
        application: number,
        extra: Record<string, number | boolean | number[]> = {},
    ) => ({
        rho: [p, q, c],
        trace: p + q,
        purity: purity(),
        gamma,
        application,
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: entities(),
        edges: [],
        description: `Initial state with excited population ${q.toFixed(4)} and coherence ${c.toFixed(4)}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta(0),
    };
    step += 1;

    const decay = Math.sqrt(1 - gamma);
    const jump = Math.sqrt(gamma);

    for (let application = 1; application <= applications; application += 1) {
        yield {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: `Application ${application}: decay factor ${decay.toFixed(4)} and jump factor ${jump.toFixed(4)}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: meta(application, { decay, jump }),
        };
        step += 1;

        const k0p = p;
        const k0q = (1 - gamma) * q;
        const k0c = decay * c;

        yield {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: `No-jump term K0 rho K0-dagger gives (${k0p.toFixed(4)}, ${k0q.toFixed(4)}) with coherence ${k0c.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: meta(application, { k0: [k0p, k0q, k0c] }),
        };
        step += 1;

        const k1p = gamma * q;

        yield {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: `Jump term K1 rho K1-dagger moves ${k1p.toFixed(4)} population into the ground state.`,
            codeLineNumber: 3,
            layout: "array",
            meta: meta(application, { k1: [k1p, 0, 0] }),
        };
        step += 1;

        p = k0p + k1p;
        q = k0q;
        c = k0c;

        yield {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: `Summed density matrix has rho00 ${p.toFixed(4)}, rho11 ${q.toFixed(4)}, coherence ${c.toFixed(4)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: meta(application),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: `Trace is ${(p + q).toFixed(6)}; purity fell to ${purity().toFixed(4)} as coherence decayed.`,
            codeLineNumber: 5,
            layout: "array",
            meta: meta(application),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: `Completed application ${application} of ${applications}.`,
            codeLineNumber: 6,
            layout: "array",
            meta: meta(application),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: entities("sorted"),
        edges: [],
        description: `Done: excited population ${q.toExponential(3)}, coherence ${c.toExponential(3)}, purity ${purity().toFixed(4)}.`,
        codeLineNumber: 7,
        layout: "array",
        meta: meta(applications),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Energy leaks. A qubit in the excited state can spontaneously drop to the ground state, and each application of the channel captures one round of that possibility. With probability gamma the excitation is lost, and with probability one minus gamma nothing happens but the surviving excitation and coherence are scaled down. Repeating the channel drives the state toward the ground state.",
        invariants: [
            "The trace of the density matrix stays one.",
            "The matrix stays positive semidefinite, so its determinant is nonnegative.",
            "The excited population is multiplied by (1 - gamma) each application.",
            "The coherence magnitude never increases.",
        ],
        correctness:
            "The Kraus operators satisfy K0-dagger K0 plus K1-dagger K1 equals the identity, so the map is trace preserving. Applying them to a diagonal-plus-coherence matrix gives exactly the stated update: rho11 scales by (1 - gamma), rho00 absorbs the difference, and the off-diagonal scales by sqrt(1 - gamma). By induction after n applications rho11 is (1 - gamma)^n times its start and the coherence is (1 - gamma)^(n/2) times its start, which is the closed form the visualization follows.",
        complexityRationale:
            "Each application multiplies a two-by-two matrix by constant-size Kraus operators, so the work per application is constant and the total is linear in the number of applications. The density matrix has four entries, so memory is constant.",
        uses: [
            "Modeling decoherence and energy relaxation in superconducting qubits",
            "Noise simulation in quantum error-correction studies",
            "Teaching completely positive trace-preserving maps",
        ],
        references: [
            "Nielsen and Chuang, Quantum Computation and Quantum Information, Chapter 8",
            "Preskill, Quantum Computing in the NISQ Era and Beyond, 2018",
        ],
        workedExample:
            "Starting from the pure plus state with excited population 0.5, coherence 0.5, and gamma 0.2, one application leaves excited population 0.4, coherence about 0.447, and purity about 0.92. Repeated application sends the population and coherence toward zero.",
    },
    id: "amplitude-damping-channel",
    name: "Amplitude Damping Channel",
    category: "quantum",
    complexity: { time: "O(applications)", space: "O(1)" },
    defaultInput: { gamma: 0.2, applications: 6, excited: 0.5, coherence: 0.5 },
    visualType: "array",
    run,
    pseudocode: [
        "start from a normalized single-qubit density matrix",
        "compute decay sqrt(1 - gamma) and jump sqrt(gamma) from the damping probability",
        "apply the no-jump operator K0 on both sides",
        "apply the jump operator K1 on both sides",
        "add the two contributions to form the new density matrix",
        "the trace stays one while the excited population and coherence shrink",
        "repeat the channel for the requested number of applications",
        "done: report populations, coherence, and purity",
    ],
};

export default module;
