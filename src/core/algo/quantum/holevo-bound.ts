/**
 * holevo-bound.ts - The Holevo Bound on Accessible Information
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given an ensemble of quantum states with prior probabilities, the Holevo
 * quantity chi is the von Neumann entropy of the average state minus the
 * average entropy of the individual states. It upper-bounds how much classical
 * information any measurement can recover about which state was prepared, and
 * it is at most log2 of the dimension. For pure states the individual entropies
 * vanish, so chi is just the entropy of the average density matrix. This module
 * builds the ensemble, computes chi, checks the dimension bound, and compares
 * it with the information recovered by a computational-basis measurement.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n states, each a constant-size 2x2 matrix
 *   Space: O(n) for the stored density matrices and display cells
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each state row shows its amplitudes, prior, one density entry, and its
 *     entropy.
 *   - The summary row shows the eigenvalues of the average state, its entropy,
 *     the Holevo quantity, and the dimension bound.
 *   - The phase being computed is highlighted.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface HolevoInput {
    states?: number[][];
    probabilities?: number[];
}

interface StateData {
    amps: [number, number];
    probability: number;
    rho00: number;
    rho01: number;
    rho11: number;
    entropy: number;
}

const defaultStates = [
    [1, 0],
    [Math.cos((70 * Math.PI) / 180), Math.sin((70 * Math.PI) / 180)],
    [Math.cos((160 * Math.PI) / 180), Math.sin((160 * Math.PI) / 180)],
];
const defaultProbabilities = [0.5, 0.3, 0.2];

/** Entropy of a 2x2 symmetric density matrix from its trace and determinant. */
function entropyFromTrace(
    trace: number,
    determinant: number,
): { lambda1: number; lambda2: number; entropy: number } {
    const gap = Math.max(0, trace * trace - 4 * determinant);
    const root = Math.sqrt(gap);
    const lambda1 = Math.max(0, (trace + root) / 2);
    const lambda2 = Math.max(0, (trace - root) / 2);
    const term = (value: number): number => (value > 1e-12 ? -value * Math.log2(value) : 0);
    return { lambda1, lambda2, entropy: term(lambda1) + term(lambda2) };
}

/** Mutual information between the state index and a computational measurement. */
function measuredInformation(states: StateData[]): number {
    const branch = [0, 0];
    for (const state of states) {
        branch[0] = branch[0]! + state.probability * state.rho00;
        branch[1] = branch[1]! + state.probability * state.rho11;
    }
    let information = 0;
    for (const state of states) {
        const outcomes = [state.rho00, state.rho11];
        for (let outcome = 0; outcome < 2; outcome += 1) {
            const joint = state.probability * (outcomes[outcome] ?? 0);
            if (joint > 1e-12 && (branch[outcome] ?? 0) > 1e-12) {
                information += joint * Math.log2(joint / (state.probability * branch[outcome]!));
            }
        }
    }
    return Math.max(0, information);
}

/** Build the state rows plus one summary row of five columns. */
function makeCells(states: StateData[], summary: string[], active: number): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const kinds = ["amp0", "amp1", "prior", "rho00", "entropy"];
    for (let row = 0; row <= states.length; row += 1) {
        const isSummary = row === states.length;
        const state = isSummary ? null : states[row]!;
        const values: string[] = isSummary
            ? summary
            : [
                  state!.amps[0].toFixed(3),
                  state!.amps[1].toFixed(3),
                  state!.probability.toFixed(3),
                  state!.rho00.toFixed(3),
                  state!.entropy.toFixed(3),
              ];
        for (let col = 0; col < 5; col += 1) {
            const label = values[col] ?? "-";
            let entityState: EntityState = "idle";
            if (label !== "-") {
                entityState = row === active ? "comparing" : isSummary ? "sorted" : "visited";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value: Number.parseFloat(label) || 0,
                state: entityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row,
                    col,
                    kind: isSummary
                        ? ["lambda1", "lambda2", "summary-entropy", "chi", "bound"][col]!
                        : kinds[col]!,
                },
            });
        }
    }
    return cells;
}

/** The Holevo bound generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HolevoInput | null) ?? {};
    const rawStates =
        Array.isArray(task.states) && task.states.length > 0
            ? task.states.filter(
                  (state) =>
                      Array.isArray(state) &&
                      state.length >= 2 &&
                      state.every((value) => Number.isFinite(Number(value))),
              )
            : defaultStates;
    const amplitudes: Array<[number, number]> = (
        rawStates.length > 0 ? rawStates : defaultStates
    ).map((state) => {
        const a = Number(state[0]) || 0;
        const b = Number(state[1]) || 0;
        const norm = Math.hypot(a, b);
        return norm > 1e-12 ? [a / norm, b / norm] : [1, 0];
    });
    const n = amplitudes.length;
    const rawProbabilities =
        Array.isArray(task.probabilities) && task.probabilities.length === n
            ? task.probabilities.map((probability) =>
                  Math.max(0, Number.isFinite(Number(probability)) ? Number(probability) : 0),
              )
            : Array.from({ length: n }, () => 1 / n);
    const probabilitySum = rawProbabilities.reduce((sum, probability) => sum + probability, 0);
    const probabilities =
        probabilitySum > 1e-12
            ? rawProbabilities.map((probability) => probability / probabilitySum)
            : Array.from({ length: n }, () => 1 / n);

    const states: StateData[] = amplitudes.map((amps, index) => {
        const probability = probabilities[index]!;
        const rho00 = amps[0] * amps[0];
        const rho01 = amps[0] * amps[1];
        const rho11 = amps[1] * amps[1];
        return { amps, probability, rho00, rho01, rho11, entropy: 0 };
    });

    const rho00 = states.reduce((sum, state) => sum + state.probability * state.rho00, 0);
    const rho01 = states.reduce((sum, state) => sum + state.probability * state.rho01, 0);
    const rho11 = states.reduce((sum, state) => sum + state.probability * state.rho11, 0);
    const trace = rho00 + rho11;
    const determinant = rho00 * rho11 - rho01 * rho01;
    const spectrum = entropyFromTrace(trace, determinant);
    const conditionalEntropy = states.reduce(
        (sum, state) => sum + state.probability * state.entropy,
        0,
    );
    const chi = Math.max(0, spectrum.entropy - conditionalEntropy);
    const bound = 1;
    const measured = measuredInformation(states);
    const summary: string[] = ["-", "-", "-", "-", "-"];
    let step = 0;
    const base = {
        rows: n + 1,
        cols: 5,
        states: n,
        probabilities: probabilities.map((probability) => probability.toFixed(3)).join(","),
        rho00,
        rho01,
        rho11,
        trace,
        determinant,
        lambda1: spectrum.lambda1,
        lambda2: spectrum.lambda2,
        entropy: spectrum.entropy,
        conditionalEntropy,
        chi,
        bound,
        measured,
        done: false,
    };

    yield {
        stepNumber: step++,
        entities: makeCells(states, summary, -1),
        edges: [],
        description: `Ensemble of ${n} qubit state(s) with priors [${probabilities.map((probability) => probability.toFixed(3)).join(", ")}]; normalize the vectors and probabilities.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...base },
    };

    yield {
        stepNumber: step++,
        entities: makeCells(states, summary, 0),
        edges: [],
        description: `Each pure state |psi> = (${states.map((state) => `[${state.amps.map((amp) => amp.toFixed(2)).join(", ")}]`).join(", ")}) has density matrix |psi><psi|; the first entry is shown per row.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: {
            ...base,
            matrices: states
                .map(
                    (state) =>
                        `${state.rho00.toFixed(3)},${state.rho01.toFixed(3)},${state.rho11.toFixed(3)}`,
                )
                .join(" | "),
        },
    };

    yield {
        stepNumber: step++,
        entities: makeCells(states, summary, n),
        edges: [],
        description: `Average density matrix rho has entries ${rho00.toFixed(3)}, ${rho01.toFixed(3)}, ${rho11.toFixed(3)}.`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { ...base },
    };

    yield {
        stepNumber: step++,
        entities: makeCells(states, summary, n),
        edges: [],
        description: `Trace is ${trace.toFixed(3)} and determinant is ${determinant.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { ...base },
    };

    summary[0] = spectrum.lambda1.toFixed(3);
    summary[1] = spectrum.lambda2.toFixed(3);
    yield {
        stepNumber: step++,
        entities: makeCells(states, summary, n),
        edges: [],
        description: `Eigenvalues from trace and determinant: ${spectrum.lambda1.toFixed(3)} and ${spectrum.lambda2.toFixed(3)} (they sum to the trace and multiply to the determinant).`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { ...base },
    };

    summary[2] = spectrum.entropy.toFixed(3);
    yield {
        stepNumber: step++,
        entities: makeCells(states, summary, n),
        edges: [],
        description: `Von Neumann entropy S(rho) = -sum lambda log2 lambda = ${spectrum.entropy.toFixed(3)} bits.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...base },
    };

    yield {
        stepNumber: step++,
        entities: makeCells(states, summary, 0),
        edges: [],
        description: `Each pure state has entropy zero, so the weighted conditional entropy is ${conditionalEntropy.toFixed(3)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            ...base,
            stateEntropies: states.map((state) => state.entropy.toFixed(3)).join(","),
        },
    };

    summary[3] = chi.toFixed(3);
    yield {
        stepNumber: step++,
        entities: makeCells(states, summary, n),
        edges: [],
        description: `Holevo quantity chi = S(rho) - sum p S(rho_i) = ${chi.toFixed(3)} bits is the most information any measurement can reveal.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { ...base },
    };

    summary[4] = bound.toFixed(3);
    yield {
        stepNumber: step++,
        entities: makeCells(states, summary, n),
        edges: [],
        description: `The qubit dimension gives log2(2) = ${bound.toFixed(3)}, and chi = ${chi.toFixed(3)} does not exceed it.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: { ...base },
    };

    yield {
        stepNumber: step++,
        entities: makeCells(states, summary, n),
        edges: [],
        description: `A computational-basis measurement recovers ${measured.toFixed(3)} bits, which is no more than chi = ${chi.toFixed(3)}.`,
        codeLineNumber: 9,
        layout: "grid",
        meta: { ...base },
    };

    yield {
        stepNumber: step,
        entities: makeCells(states, summary, -1),
        edges: [],
        description: `Done: chi = ${chi.toFixed(3)}, bound = ${bound.toFixed(3)}, measurement = ${measured.toFixed(3)} bits.`,
        codeLineNumber: 10,
        layout: "grid",
        meta: { ...base, done: true },
    };
}

/** The Holevo bound module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Prepare one of several quantum states according to known probabilities, then hand the state to someone who must guess which one it was. The average state carries an entropy, and each individual state carries its own; the difference is the Holevo quantity. No measurement can extract more classical information about the label than that difference, no matter how clever the detector.",
        invariants: [
            "Probabilities and state vectors are normalized before use.",
            "The average density matrix is the prior-weighted sum of the individual matrices.",
            "Its eigenvalues are nonnegative and sum to the trace.",
            "The Holevo quantity never exceeds log2 of the Hilbert-space dimension.",
        ],
        correctness:
            "For an ensemble {p_i, rho_i}, Holevo's theorem states that the mutual information between the label and any measurement outcome is at most chi = S(sum p_i rho_i) - sum p_i S(rho_i). The proof uses the joint state of the label and the quantum system, strong subadditivity, and the fact that a measurement is a quantum channel that cannot increase mutual information. Since the average state lives in dimension d, its entropy is at most log2 d, so chi is bounded by log2 d. For pure states every S(rho_i) is zero, leaving chi = S(rho).",
        complexityRationale:
            "Each of the n states contributes a constant number of 2x2 matrix operations and the average is accumulated in one pass, so the time is O(n). Storing one density matrix per state and the display grid uses O(n) space.",
        uses: [
            "Bounding the capacity of classical information over a quantum channel",
            "Analyzing quantum key distribution and state-discrimination limits",
            "Teaching the difference between quantum and accessible information",
        ],
        references: [
            "Holevo, Bounds for the Quantity of Information Transmitted by a Quantum Communication Channel, Problems of Information Transmission, 1973",
            "Nielsen and Chuang, Quantum Computation and Quantum Information, Section 12.1",
            "Cover and Thomas, Elements of Information Theory, entropy and mutual information",
        ],
        workedExample:
            "For states at zero, seventy, and one hundred sixty degrees with priors 0.5, 0.3, and 0.2, the average density matrix has trace one and some determinant between zero and one quarter. Its entropy, about half a bit for these angles, is the Holevo quantity because every state is pure. A computational-basis measurement recovers less than that, illustrating the gap between what is present and what can be read out.",
    },
    id: "holevo-bound",
    name: "Holevo Bound",
    category: "quantum",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { states: defaultStates, probabilities: defaultProbabilities },
    visualType: "grid",
    run,
    pseudocode: [
        "normalize the state vectors and the prior probabilities",
        "build each pure-state density matrix psi psi-transpose",
        "average the matrices with their priors",
        "compute the trace and determinant of the average state",
        "read its eigenvalues from the trace and determinant",
        "compute the von Neumann entropy minus sum lambda log2 lambda",
        "compute the entropy of each individual state",
        "subtract the weighted conditional entropy to get chi",
        "compare chi with the log2 of the dimension bound",
        "evaluate a computational-basis measurement's mutual information",
        "done: report chi, the bound, and the measured information",
    ],
};

export default module;
