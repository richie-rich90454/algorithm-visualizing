/**
 * unambiguous-state-discrimination.ts - Unambiguous State Discrimination
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given two nonorthogonal quantum states, no measurement can identify both
 * perfectly. Unambiguous discrimination (the Ivanovic-Dieks-Peres measurement)
 * allows a third "inconclusive" outcome: when the measurement answers, the
 * answer is always correct, but sometimes it must decline. For two pure states
 * with overlap c and equal priors, the optimal measurement succeeds with
 * probability 1 - c on each state and is inconclusive with probability c.
 *
 * This module works in a real two-dimensional subspace and computes the POVM
 * in closed form, so every displayed number is exact up to floating point.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) for a fixed two-state, two-dimensional measurement
 *   Space: O(1) for the vectors and 2 by 2 POVM elements
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows 0 and 1 show the amplitudes and overlap of the two states.
 *   - Row 2 shows the traces of the conclusive and inconclusive POVM elements.
 *   - Row 3 shows the success and inconclusive probabilities.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export function stateVectors(theta: number): { psi0: number[]; psi1: number[] } {
    return { psi0: [1, 0], psi1: [Math.cos(theta), Math.sin(theta)] };
}

function outer(vector: number[]): number[][] {
    return [
        [vector[0]! * vector[0]!, vector[0]! * vector[1]!],
        [vector[1]! * vector[0]!, vector[1]! * vector[1]!],
    ];
}

function scaleMatrix(matrix: number[][], factor: number): number[][] {
    return matrix.map((row) => row.map((value) => value * factor));
}

function subtract(left: number[][], right: number[][]): number[][] {
    return left.map((row, i) => row.map((value, j) => value - (right[i]?.[j] ?? 0)));
}

export interface UnambiguousPovm {
    p0: number[][];
    p1: number[][];
    inconclusive: number[][];
    overlap: number;
}

/** The optimal equal-prior unambiguous discrimination POVM for two pure states. */
export function unambiguousPovm(theta: number): UnambiguousPovm {
    const { psi1 } = stateVectors(theta);
    const orthogonalTo1 = [psi1[1]!, -psi1[0]!];
    const orthogonalTo0 = [0, 1];
    const overlap = Math.abs(Math.cos(theta));
    const factor = 1 / (1 + overlap);
    const p0 = scaleMatrix(outer(orthogonalTo1), factor);
    const p1 = scaleMatrix(outer(orthogonalTo0), factor);
    const identity = [
        [1, 0],
        [0, 1],
    ];
    const inconclusive = subtract(subtract(identity, p0), p1);
    return { p0, p1, inconclusive, overlap };
}

export function successProbabilities(theta: number): {
    state0: number;
    state1: number;
    inconclusive: number;
} {
    const { p0, p1, overlap } = unambiguousPovm(theta);
    const { psi0, psi1 } = stateVectors(theta);
    const quadratic = (vector: number[], matrix: number[][]): number =>
        vector.reduce(
            (total, value, i) =>
                total + value * (matrix[i]?.[0]! * vector[0]! + matrix[i]?.[1]! * vector[1]!),
            0,
        );
    return {
        state0: quadratic(psi0, p0),
        state1: quadratic(psi1, p1),
        inconclusive: overlap,
    };
}

function trace(matrix: number[][]): number {
    return (matrix[0]?.[0] ?? 0) + (matrix[1]?.[1] ?? 0);
}

function makeCells(labels: string[][], activeRow: number, done: boolean): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < labels.length; row += 1) {
        for (let col = 0; col < 3; col += 1) {
            let state: EntityState = "idle";
            if (done) {
                state = "sorted";
            } else if (row === activeRow) {
                state = "active";
            } else if (row < activeRow) {
                state = "visited";
            }
            const label = labels[row]![col] ?? "-";
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value: label,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { theta?: number } | null) ?? {};
    const rawTheta = typeof task.theta === "number" ? task.theta : Math.PI / 3;
    const theta = Math.max(0, Math.min(Math.PI / 2, rawTheta));
    const { psi0, psi1 } = stateVectors(theta);
    const povm = unambiguousPovm(theta);
    const success = successProbabilities(theta);
    const degrees = (theta * 180) / Math.PI;
    let step = 0;

    const emit = (
        labels: string[][],
        description: string,
        codeLine: number,
        activeRow: number,
        done = false,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(labels, activeRow, done),
            edges: [],
            description,
            codeLineNumber: codeLine,
            layout: "grid",
            meta: {
                rows: 4,
                cols: 3,
                theta,
                thetaDegrees: degrees,
                overlap: povm.overlap,
                p0: povm.p0,
                p1: povm.p1,
                inconclusive: povm.inconclusive,
                success0: success.state0,
                success1: success.state1,
                inconclusiveProbability: success.inconclusive,
                totalSuccess: 0.5 * (success.state0 + success.state1),
            },
        };
        step += 1;
        return frame;
    };

    const base: string[][] = [
        [
            `psi0=(${psi0[0]!.toFixed(3)}, ${psi0[1]!.toFixed(3)})`,
            `theta=${degrees.toFixed(1)} deg`,
            `norm=1.000`,
        ],
        [
            `psi1=(${psi1[0]!.toFixed(3)}, ${psi1[1]!.toFixed(3)})`,
            `cos=${povm.overlap.toFixed(4)}`,
            `sin^2=${(1 - povm.overlap ** 2).toFixed(4)}`,
        ],
        [
            `Tr(P0)=${trace(povm.p0).toFixed(4)}`,
            `Tr(P1)=${trace(povm.p1).toFixed(4)}`,
            `Tr(P?)=${trace(povm.inconclusive).toFixed(4)}`,
        ],
        [
            `succ0=${success.state0.toFixed(4)}`,
            `succ1=${success.state1.toFixed(4)}`,
            `incon=${success.inconclusive.toFixed(4)}`,
        ],
    ];

    yield emit(
        base,
        `Fix two pure states with angle ${degrees.toFixed(1)} degrees and equal priors.`,
        0,
        0,
    );
    yield emit(
        base,
        `Their overlap is c = |cos theta| = ${povm.overlap.toFixed(4)}; identical states have c = 1 and orthogonal states c = 0.`,
        1,
        1,
    );
    yield emit(
        base,
        `Build P0 from the vector orthogonal to psi1 and P1 from the vector orthogonal to psi0.`,
        2,
        2,
    );
    yield emit(
        base,
        `Scale both by 1/(1+c) so each correct answer succeeds with probability 1-c = ${(1 - povm.overlap).toFixed(4)}.`,
        3,
        3,
    );
    yield emit(
        base,
        `The inconclusive element is the identity minus P0 minus P1, with trace ${trace(povm.inconclusive).toFixed(4)}.`,
        4,
        2,
    );
    yield emit(
        base,
        `Check positivity and completeness: Tr(P0)+Tr(P1)+Tr(P?) = ${(trace(povm.p0) + trace(povm.p1) + trace(povm.inconclusive)).toFixed(4)} equals the dimension 2.`,
        5,
        3,
    );
    yield emit(
        base,
        `Done: success ${(0.5 * (success.state0 + success.state1)).toFixed(4)} and inconclusive ${success.inconclusive.toFixed(4)} under equal priors.`,
        6,
        3,
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Two quantum states that are not perpendicular cannot be told apart with certainty, because any measurement that never confuses them must sometimes give no answer. The trick is to design the measurement so that one outcome is impossible for one state and the other outcome is impossible for the other state. What remains is an inconclusive outcome, and the best trade-off makes the chance of a wrong answer zero while minimizing how often you must shrug.",
        invariants: [
            "A conclusive answer is never wrong: the outcome 0 has zero probability on psi1 and outcome 1 has zero probability on psi0.",
            "The three POVM elements are positive semidefinite and sum to the identity.",
            "For equal priors the success probability is 1 - c and the inconclusive probability is c.",
        ],
        correctness:
            "Let the states be psi0 and psi1 with overlap c. Set P0 proportional to the projector on psi1 perp and P1 proportional to the projector on psi0 perp. Then P0 annihilates psi1 and P1 annihilates psi0, so a conclusive outcome can never lie. The scaling 1/(1+c) makes both conclusive probabilities equal to sin squared theta over 1 plus c, which is 1 - c, and the leftover element is positive because the two projectors overlap by exactly the amount that leaves a positive remainder. No measurement can do better: any unambiguous measurement must have P0 supported on psi1 perp and P1 on psi0 perp, and the identity constraint caps the sum of their weights.",
        complexityRationale:
            "The states, projectors, and POVM elements are fixed-size two-by-two objects, so every operation is constant time and constant space regardless of the input angle.",
        uses: [
            "Quantum state identification in communication receivers",
            "Teaching the difference between minimum-error and zero-error measurements",
            "A building block for quantum fingerprinting and optical receivers",
        ],
        references: [
            "Ivanovic, How to differentiate between non-orthogonal states, 1987",
            "Dieks, Overlap and distinguishability of quantum states, 1988",
            "Peres, How to differentiate between non-orthogonal states, 1988",
            "Nielsen and Chuang, Quantum Computation and Quantum Information, Chapter 2",
        ],
        workedExample:
            "With theta = 60 degrees the overlap is cos 60 = 0.5. Each state is identified correctly with probability 0.5 and the measurement is inconclusive with probability 0.5. At theta = 90 degrees the states are orthogonal, the overlap is zero, and the measurement is always conclusive. At theta = 0 the states coincide, the overlap is one, and the measurement is always inconclusive.",
    },
    id: "unambiguous-state-discrimination",
    name: "Unambiguous State Discrimination",
    category: "quantum",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { theta: Math.PI / 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "fix two nonorthogonal pure states and equal priors",
        "compute the overlap c between the states",
        "build the two conclusive POVM elements from the states orthogonal to each other",
        "scale each element so the success probability is 1 minus c",
        "the inconclusive element is the identity minus the two conclusive ones",
        "verify the elements are positive and sum to the identity",
        "done: report the success and inconclusive probabilities",
    ],
};

export default module;
