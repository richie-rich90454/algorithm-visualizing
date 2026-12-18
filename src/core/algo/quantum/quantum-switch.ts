/**
 * quantum-switch.ts - Quantum Switch for Two Gate Orders
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The quantum switch applies two operations A and B to a target system in an
 * order that is controlled by a qubit. On the zero branch the target sees A
 * then B; on the one branch it sees B then A. When the control starts in the
 * plus state, the final state is a coherent superposition of both orders.
 * If A and B commute the two branches agree and the control stays unentangled.
 * If they do not, the branches differ and the target becomes entangled with
 * the control, which is the resource behind indefinite causal order.
 *
 * ---------------------------------------------------------------------------
 * Scope of the model
 * ---------------------------------------------------------------------------
 * This is an exact two-qubit simulation with real amplitudes and single-qubit
 * gates. It shows the coherent control of order, not a physical realization
 * of the switch or any communication advantage.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) for four amplitudes and constant-size gates
 *   Space: O(1) for the four amplitudes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Four bars show the amplitudes of 00, 01, 10, and 11.
 *   - The branch being updated is yellow.
 *   - The final frame reports the commutator and the target purity.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type GateName = "X" | "Z" | "H";
type PsiName = "0" | "1" | "plus";

const S = Math.SQRT1_2;
const GATES: Record<GateName, number[][]> = {
    X: [
        [0, 1],
        [1, 0],
    ],
    Z: [
        [1, 0],
        [0, -1],
    ],
    H: [
        [S, S],
        [S, -S],
    ],
};
const LABELS = ["00", "01", "10", "11"];

/** Multiply two 2 by 2 matrices. */
function multiply(left: number[][], right: number[][]): number[][] {
    const out = [
        [0, 0],
        [0, 0],
    ];
    for (let i = 0; i < 2; i += 1) {
        for (let j = 0; j < 2; j += 1) {
            out[i]![j] =
                (left[i]?.[0] ?? 0) * (right[0]?.[j] ?? 0) +
                (left[i]?.[1] ?? 0) * (right[1]?.[j] ?? 0);
        }
    }
    return out;
}

/** Apply a 2 by 2 matrix to a two-vector. */
function applyMatrix(matrix: number[][], vector: number[]): number[] {
    return [0, 1].map(
        (i) => (matrix[i]?.[0] ?? 0) * (vector[0] ?? 0) + (matrix[i]?.[1] ?? 0) * (vector[1] ?? 0),
    );
}

/** Apply a controlled gate to one branch of the two-qubit state. */
function applyControlled(state: number[], gate: number[][], control: number): number[] {
    const next = [...state];
    for (let t = 0; t < 2; t += 1) {
        next[control * 2 + t] =
            (gate[t]?.[0] ?? 0) * (state[control * 2] ?? 0) +
            (gate[t]?.[1] ?? 0) * (state[control * 2 + 1] ?? 0);
    }
    return next;
}

function bars(amplitudes: number[], highlight: number): VisualEntity[] {
    const probabilities = amplitudes.map((value) => value * value);
    const peak = probabilities.indexOf(Math.max(...probabilities));
    return amplitudes.map((amplitude, index) => {
        const state: EntityState =
            index === highlight
                ? "comparing"
                : index === peak
                  ? "active"
                  : Math.abs(amplitude) > 1e-12
                    ? "visited"
                    : "idle";
        return {
            id: `bar-${index}`,
            type: "bar",
            label: LABELS[index] ?? String(index),
            value: amplitude,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, probability: probabilities[index] ?? 0 },
        };
    });
}

/** Run the two-qubit quantum switch. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: GateName; b?: GateName; psi?: PsiName } | null) ?? {};
    const a: GateName = task.a === "X" || task.a === "Z" || task.a === "H" ? task.a : "X";
    const b: GateName = task.b === "X" || task.b === "Z" || task.b === "H" ? task.b : "Z";
    const psiName: PsiName = task.psi === "1" || task.psi === "plus" ? task.psi : "0";
    const psi = psiName === "0" ? [1, 0] : psiName === "1" ? [0, 1] : [S, S];
    const gateA = GATES[a];
    const gateB = GATES[b];

    let state = [S * (psi[0] ?? 0), S * (psi[1] ?? 0), S * (psi[0] ?? 0), S * (psi[1] ?? 0)];

    const branch = (order: "ab" | "ba"): number[] => {
        const first = order === "ab" ? gateA : gateB;
        const second = order === "ab" ? gateB : gateA;
        return applyMatrix(second, applyMatrix(first, psi));
    };
    const branch0 = branch("ab");
    const branch1 = branch("ba");
    const ab = multiply(gateA, gateB);
    const ba = multiply(gateB, gateA);
    let commutator = 0;
    for (let i = 0; i < 2; i += 1) {
        for (let j = 0; j < 2; j += 1) {
            commutator = Math.max(commutator, Math.abs((ab[i]?.[j] ?? 0) - (ba[i]?.[j] ?? 0)));
        }
    }
    const probabilities = (values: number[]): number[] => values.map((value) => value * value);
    const targetDensity = (values: number[]): number[][] => {
        const rho = [
            [0, 0],
            [0, 0],
        ];
        for (let t = 0; t < 2; t += 1) {
            for (let u = 0; u < 2; u += 1) {
                rho[t]![u] =
                    (values[t] ?? 0) * (values[u] ?? 0) +
                    (values[2 + t] ?? 0) * (values[2 + u] ?? 0);
            }
        }
        return rho;
    };
    const purityOf = (values: number[]): number => {
        const rho = targetDensity(values);
        let purity = 0;
        for (let i = 0; i < 2; i += 1) {
            for (let j = 0; j < 2; j += 1) purity += (rho[i]?.[j] ?? 0) * (rho[j]?.[i] ?? 0);
        }
        return purity;
    };

    let step = 0;
    const frame = (line: number, description: string, highlight: number): VisualFrame => {
        const probs = probabilities(state);
        return {
            stepNumber: step,
            entities: bars(state, highlight),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                gateA: a,
                gateB: b,
                psi: psiName,
                amplitudes: [...state],
                probabilities: probs,
                controlProb: (probs[2] ?? 0) + (probs[3] ?? 0),
                branch0,
                branch1,
                commutator,
                commuting: commutator < 1e-12,
                purity: purityOf(state),
            },
        };
    };

    yield frame(0, `Control in the plus state; target starts as ${psiName}.`, -1);
    step += 1;
    state = applyControlled(state, gateA, 0);
    yield frame(1, `On the zero branch, apply ${a} first.`, 0);
    step += 1;
    state = applyControlled(state, gateB, 0);
    yield frame(2, `On the zero branch, apply ${b} second, giving ${b}${a}.`, 1);
    step += 1;
    state = applyControlled(state, gateB, 1);
    yield frame(3, `On the one branch, apply ${b} first.`, 2);
    step += 1;
    state = applyControlled(state, gateA, 1);
    yield frame(4, `On the one branch, apply ${a} second, giving ${a}${b}.`, 3);
    step += 1;
    yield frame(5, `Combine both branches with equal amplitude.`, -1);
    step += 1;
    yield frame(
        6,
        `Measuring the control finds one with probability ${((state[2] ?? 0) ** 2 + (state[3] ?? 0) ** 2).toFixed(4)}.`,
        -1,
    );
    step += 1;
    yield frame(
        7,
        `Done: commutator size ${commutator.toFixed(4)}, target purity ${purityOf(state).toFixed(4)}.`,
        -1,
    );
}

/** The quantum switch module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Normally two gates are applied in a fixed order. The quantum switch puts the order itself in superposition by entangling a control qubit with which gate went first. The two branches then interfere, and how much they differ is exactly how much the gates fail to commute. Commuting gates give a product state; non-commuting gates entangle control and target.",
        invariants: [
            "The state stays normalized because every controlled gate is unitary.",
            "The zero branch holds B A applied to the target and the one branch holds A B.",
            "If A and B commute, both branches are identical and the target stays pure.",
        ],
        correctness:
            "Applying a gate only on its control branch is exactly the block-diagonal controlled operation diag(U, I) or diag(I, U), which is unitary. Starting from the plus control, the result is (|0> B A |psi> + |1> A B |psi>) / sqrt 2. When A and B commute the two branch vectors are equal, the state factors as plus tensor (A B |psi>), and the reduced target density has purity one. Otherwise the branch vectors differ and the target is mixed.",
        complexityRationale:
            "The state has four amplitudes and each controlled gate does constant work on two of them, so both time and space are constant for this fixed two-qubit system.",
        uses: [
            "Studying indefinite causal order in quantum information",
            "Process-matrix formulations of quantum mechanics",
            "Teaching controlled operations and entanglement",
        ],
        references: [
            "Chiribella et al., Quantum computations without definite causal structure, Physical Review A, 2013",
            "Procopio et al., Experimental perfect state transfer in a quantum switch, Nature Communications, 2015",
        ],
        workedExample:
            "With A = X, B = H, and the target in zero, the zero branch computes H X |0> = |-> and the one branch computes X H |0> = |+>. The branches are not collinear, so the final state is entangled and the target purity drops below one. Replacing B with X makes both branches |1>, so the control and target stay in a product state.",
    },
    id: "quantum-switch",
    name: "Quantum Switch (Coherent Gate Order)",
    category: "quantum",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { a: "X", b: "H", psi: "0" },
    visualType: "array",
    run,
    pseudocode: [
        "start the control qubit in the plus state and the target in the given state",
        "apply the first gate to the target on the control-equals-zero branch",
        "apply the second gate to the target on the control-equals-zero branch",
        "apply the second gate to the target on the control-equals-one branch",
        "apply the first gate to the target on the control-equals-one branch",
        "combine the two branches with equal amplitude",
        "measure the control to see the interference between the two gate orders",
        "done: report the amplitudes and the size of the commutator",
    ],
};

export default module;
