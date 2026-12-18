/**
 * universal-quantum-cloning.ts - Optimal Universal 1 to 2 Qubit Cloning
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The no-cloning theorem forbids a perfect copy of an unknown qubit, but an
 * approximate copy is possible. The Bužek-Hillery machine is the optimal
 * symmetric universal cloner: it maps one input qubit and a blank ancilla into
 * two clones whose mixed states are identical, each with fidelity 5/6 against
 * the input. Perfect copying would reach fidelity 1 and measuring then
 * re-preparing would reach only 2/3.
 *
 * This is an exact small state-vector simulation of the cloner's unitary on
 * three qubits, followed by a partial trace.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) for the fixed three-qubit state
 *   Space: O(1) for the eight amplitudes and two density matrices
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Eight bars show the computational-basis amplitudes.
 *   - Density-matrix frames reuse the bars for rho entries and the fidelity.
 *   - The active quantity is yellow; the final comparison is green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const BASIS = ["000", "001", "010", "011", "100", "101", "110", "111"];
const SQRT_23 = Math.sqrt(2 / 3);
const SQRT_16 = Math.sqrt(1 / 6);

/** Build eight bars with explicit labels. */
function makeBars(values: number[], labels: string[], active: number): VisualEntity[] {
    return values.map((value, index) => {
        const state: EntityState = index === active ? "comparing" : "idle";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: `${labels[index] ?? String(index)}=${value.toFixed(4)}`,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, role: labels[index] ?? "value" },
        };
    });
}

/** Reduced density matrix of one qubit of a three-qubit real state. */
function reduced(state: number[], qubit: number): number[][] {
    const mask = 1 << (2 - qubit);
    const rho = [
        [0, 0],
        [0, 0],
    ];
    for (let a = 0; a < 8; a += 1) {
        for (let b = 0; b < 8; b += 1) {
            if ((a & ~mask) !== (b & ~mask)) continue;
            const row = (a & mask) === 0 ? 0 : 1;
            const col = (b & mask) === 0 ? 0 : 1;
            rho[row]![col]! += (state[a] ?? 0) * (state[b] ?? 0);
        }
    }
    return rho;
}

/** Fidelity of a qubit density matrix with the pure state (alpha, beta). */
function fidelity(rho: number[][], alpha: number, beta: number): number {
    return alpha * alpha * rho[0]![0]! + beta * beta * rho[1]![1]! + 2 * alpha * beta * rho[0]![1]!;
}

/** The universal quantum cloning generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { alpha?: number; beta?: number } | null) ?? {};
    let alpha = Number(task.alpha ?? 0.6);
    let beta = Number(task.beta ?? 0.8);
    if (!Number.isFinite(alpha) || !Number.isFinite(beta)) {
        alpha = 1;
        beta = 0;
    }
    if (Math.hypot(alpha, beta) < 1e-12) {
        alpha = 1;
        beta = 0;
    }
    const norm = Math.hypot(alpha, beta) || 1;
    alpha /= norm;
    beta /= norm;

    // The cloner's action on the two computational inputs of the qubit.
    const zeroBranch = [SQRT_23, 0, 0, SQRT_16, 0, SQRT_16, 0, 0];
    const oneBranch = [0, 0, SQRT_16, 0, SQRT_16, 0, 0, SQRT_23];
    const state = zeroBranch.map((value, index) => alpha * value + beta * (oneBranch[index] ?? 0));

    const rhoA = reduced(state, 0);
    const rhoB = reduced(state, 1);
    const fidelityA = fidelity(rhoA, alpha, beta);
    const fidelityB = fidelity(rhoB, alpha, beta);
    const ideal = 5 / 6;
    const perfect = 1;
    const measurePrepare = 2 / 3;

    const base = {
        alpha,
        beta,
        amplitudes: [...state],
        rhoA: rhoA.flat(),
        rhoB: rhoB.flat(),
        fidelityA,
        fidelityB,
    };
    const inputBars = [alpha, beta, 0, 0, 0, 0, 0, 0];
    const inputLabels = ["alpha", "beta", "-", "-", "-", "-", "-", "-"];
    const rhoLabels = ["r00", "r01", "r10", "r11", "F", "-", "-", "-"];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(inputBars, inputLabels, 0),
        edges: [],
        description: `Input qubit ${alpha.toFixed(4)}|0> + ${beta.toFixed(4)}|1> is normalized before cloning.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...base, stage: "input" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(zeroBranch, BASIS, 0),
        edges: [],
        description:
            "On |0> the cloner returns sqrt(2/3)|00> plus sqrt(1/6) on each one-clone-one state.",
        codeLineNumber: 1,
        layout: "array",
        meta: { ...base, stage: "zero-branch" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(oneBranch, BASIS, 7),
        edges: [],
        description: "On |1> the cloner is the mirror image, swapping the roles of zero and one.",
        codeLineNumber: 2,
        layout: "array",
        meta: { ...base, stage: "one-branch" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(state, BASIS, -1),
        edges: [],
        description: `Linearity combines the branches into eight amplitudes with total probability ${state.reduce((t, a) => t + a * a, 0).toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: { ...base, stage: "combined" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(
            [rhoA[0]![0]!, rhoA[0]![1]!, rhoA[1]![0]!, rhoA[1]![1]!, fidelityA, 0, 0, 0],
            rhoLabels,
            4,
        ),
        edges: [],
        description: `Tracing out the ancilla and clone B leaves clone A with fidelity ${fidelityA.toFixed(6)}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: { ...base, stage: "clone-a" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(
            [rhoB[0]![0]!, rhoB[0]![1]!, rhoB[1]![0]!, rhoB[1]![1]!, fidelityB, 0, 0, 0],
            rhoLabels,
            4,
        ),
        edges: [],
        description: `Clone B is symmetric and also has fidelity ${fidelityB.toFixed(6)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: { ...base, stage: "clone-b" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(
            [fidelityA, fidelityB, ideal, 0, 0, 0, 0, 0],
            ["FA", "FB", "5/6", "-", "-", "-", "-", "-"],
            2,
        ),
        edges: [],
        description: `Both fidelities equal the optimal 5/6 = ${ideal.toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { ...base, ideal, stage: "fidelity" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(
            [perfect, ideal, measurePrepare, 0, 0, 0, 0, 0],
            ["perfect", "cloner", "measure", "-", "-", "-", "-", "-"],
            1,
        ),
        edges: [],
        description:
            "Perfect copying would be 1, the cloner reaches 5/6, and measure-and-prepare only 2/3.",
        codeLineNumber: 7,
        layout: "array",
        meta: { ...base, ideal, perfect, measurePrepare, stage: "compare" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(
            [fidelityA, fidelityB, ideal, 0, 0, 0, 0, 0],
            ["FA", "FB", "5/6", "-", "-", "-", "-", "-"],
            -1,
        ),
        edges: [],
        description: `Done: universal cloning gives identical clones at fidelity ${ideal.toFixed(6)}.`,
        codeLineNumber: 8,
        layout: "array",
        meta: { ...base, ideal, perfect, measurePrepare, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "You cannot photocopy an unknown quantum state, because a copy would have to reveal both the zero and one components and those cannot be read at once. But you can make two imperfect copies by entangling the input with a blank qubit in a carefully chosen way. The best symmetric machine makes the two outputs identical and wrong only a sixth of the time.",
        invariants: [
            "The output state vector always has norm one.",
            "The two clones have the same reduced density matrix.",
            "The fidelity is independent of the input state, which is what universal means.",
        ],
        correctness:
            "The cloner is linear, so it suffices to define it on |0> and |1> and extend. Direct partial trace of the three-qubit output gives each clone the state two thirds of the input projector plus one sixth of the identity. Its fidelity with the input is therefore two thirds plus one sixth, which is five sixths. Optimality follows from the no-cloning bound: the maximal symmetric one-to-two fidelity is five sixths, and the same trace computation shows the cloner attains it for every input.",
        complexityRationale:
            "The state has eight amplitudes and the partial traces touch a constant number of index pairs, so time and space are constant for this fixed three-qubit instance. A general n-qubit cloner would scale exponentially with n in a state-vector simulator.",
        uses: [
            "Teaching the quantitative limit behind no-cloning",
            "Analyzing optimal attacks on quantum key distribution",
            "Building blocks for cloning-based error mitigation",
        ],
        references: [
            "Wootters and Zurek, A Single Quantum Cannot Be Cloned, Nature, 1982",
            "Bužek and Hillery, Quantum Copying: Beyond the No-Cloning Theorem, Physical Review A, 1996",
        ],
        workedExample:
            "For the input 0.6|0> + 0.8|1>, tracing out the ancilla and the other clone leaves a density matrix whose fidelity with the input is exactly 5/6, about 0.8333. Both clones report the same value, while a perfect copy would report 1 and a classical measure-and-prepare strategy only 2/3.",
    },
    id: "universal-quantum-cloning",
    name: "Universal Quantum Cloning",
    category: "quantum",
    complexity: { time: "O(1) three qubits", space: "O(1)" },
    defaultInput: { alpha: 0.6, beta: 0.8 },
    visualType: "array",
    run,
    pseudocode: [
        "normalize the input qubit state",
        "write the cloner's action on the zero basis state",
        "write the cloner's action on the one basis state",
        "combine both branches by linearity",
        "trace out the ancilla and the other clone for qubit A",
        "trace out the ancilla and the other clone for qubit B",
        "compute the fidelity of each clone with the input",
        "compare against the perfect-copy fidelity of one",
        "done: report the fidelity of five sixths",
    ],
};

export default module;
