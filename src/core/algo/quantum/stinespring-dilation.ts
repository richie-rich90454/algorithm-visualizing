/**
 * stinespring-dilation.ts - Stinespring Dilation of a Quantum Channel
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Every completely positive trace-preserving map can be written as a unitary
 * acting on the system together with a fresh environment, followed by
 * discarding the environment. For a channel with Kraus operators K_a the
 * isometry sends |psi>|0> to the sum of K_a|psi>|a>. This module builds that
 * isometry for the amplitude-damping channel, completes it to a full unitary,
 * applies it, and traces the environment out to show the channel comes back.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(d^4) for a d-dimensional system (constant here, d = 2)
 *   Space: O(d^2) for the dilated state
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Four bars show the joint amplitudes on |system, environment>.
 *   - Three bars show the reduced system state, three more the direct channel.
 *   - meta carries the Kraus operators, the isometry, and the unitary.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface DilationInput {
    gamma?: number;
    state?: [number, number];
}

function makeBars(
    joint: number[],
    reduced: number[],
    direct: number[],
    stage: string,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    joint.forEach((amplitude, index) => {
        entities.push({
            id: `joint-${index}`,
            type: "bar",
            label: `j${index}=${amplitude.toFixed(3)}`,
            value: amplitude,
            state: stage === "joint" ? "comparing" : "visited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { group: "joint", index },
        });
    });
    const reducedLabels = ["00", "11", "01"];
    reducedLabels.forEach((label, index) => {
        entities.push({
            id: `red-${label}`,
            type: "bar",
            label: `r${label}=${(reduced[index] ?? 0).toFixed(3)}`,
            value: reduced[index] ?? 0,
            state: stage === "reduced" ? "comparing" : "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { group: "reduced", index },
        });
    });
    reducedLabels.forEach((label, index) => {
        entities.push({
            id: `dir-${label}`,
            type: "bar",
            label: `d${label}=${(direct[index] ?? 0).toFixed(3)}`,
            value: direct[index] ?? 0,
            state: stage === "direct" ? "comparing" : "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { group: "direct", index },
        });
    });
    return entities;
}

/** Orthonormal completion of the isometry columns to a full unitary. */
function completeBasis(columns: number[][]): number[][] {
    const basis = columns.map((column) => [...column]);
    for (let axis = 0; axis < 4 && basis.length < 4; axis += 1) {
        let vector = [0, 0, 0, 0];
        vector[axis] = 1;
        for (let pass = 0; pass < 2; pass += 1) {
            for (const column of basis) {
                const dot = vector.reduce(
                    (sum, value, index) => sum + value * (column[index] ?? 0),
                    0,
                );
                vector = vector.map((value, index) => value - dot * (column[index] ?? 0));
            }
        }
        const norm = Math.hypot(...vector);
        if (norm > 1e-9) {
            basis.push(vector.map((value) => value / norm));
        }
    }
    return basis;
}

/** The Stinespring dilation generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DilationInput | null) ?? {};
    const gamma = Math.min(1, Math.max(0, typeof task.gamma === "number" ? task.gamma : 0.36));
    const state: [number, number] =
        Array.isArray(task.state) && task.state.length === 2
            ? [Number(task.state[0]), Number(task.state[1])]
            : [0.6, 0.8];
    const norm = Math.hypot(state[0], state[1]) || 1;
    const psi: [number, number] = [state[0] / norm, state[1] / norm];
    const root = Math.sqrt(1 - gamma);
    const rootG = Math.sqrt(gamma);

    const kraus = [
        [
            [1, 0],
            [0, root],
        ],
        [
            [0, rootG],
            [0, 0],
        ],
    ];

    const col0 = [kraus[0]![0]![0]!, kraus[0]![1]![0]!, kraus[1]![0]![0]!, kraus[1]![1]![0]!];
    const col1 = [kraus[0]![0]![1]!, kraus[0]![1]![1]!, kraus[1]![0]![1]!, kraus[1]![1]![1]!];
    const unitaryColumns = completeBasis([col0, col1]);
    const unitary = Array.from({ length: 4 }, (_, row) =>
        Array.from({ length: 4 }, (_, column) => unitaryColumns[column]?.[row] ?? 0),
    );

    const joint = unitary.map((row) => row[0]! * psi[0] + row[1]! * psi[1]);
    const reduced = [
        joint[0]! * joint[0]! + joint[2]! * joint[2]!,
        joint[1]! * joint[1]! + joint[3]! * joint[3]!,
        joint[0]! * joint[1]! + joint[2]! * joint[3]!,
    ];
    const k0 = [psi[0], psi[1] * root];
    const k1 = [psi[1] * rootG, 0];
    const direct = [
        k0[0]! * k0[0]! + k1[0]! * k1[0]!,
        k0[1]! * k0[1]! + k1[1]! * k1[1]!,
        k0[0]! * k0[1]! + k1[0]! * k1[1]!,
    ];
    const error = Math.max(
        ...reduced.map((value, index) => Math.abs(value - (direct[index] ?? 0))),
    );
    const unitaryError = Math.max(
        ...Array.from({ length: 4 }, (_, i) =>
            Array.from({ length: 4 }, (_, j) => {
                const value = unitary.reduce((sum, row, k) => sum + row[i]! * row[j]!, 0);
                return Math.abs(value - (i === j ? 1 : 0));
            }),
        ).flat(),
    );

    let step = 0;
    const emit = (
        description: string,
        codeLine: number,
        stage: string,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(joint, reduced, direct, stage),
            edges: [],
            description,
            codeLineNumber: codeLine,
            layout: "array",
            meta: {
                gamma,
                state: psi,
                kraus: kraus.flat(2),
                isometry: [...col0, ...col1],
                unitary: unitary.flat(),
                joint: [...joint],
                reduced,
                direct,
                error,
                unitaryError,
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Amplitude damping with gamma ${gamma.toFixed(2)} on state (${psi[0].toFixed(2)}, ${psi[1].toFixed(2)}).`,
        0,
        "none",
    );
    yield emit("Embed each Kraus operator as a column block of the isometry.", 1, "none");
    yield emit(
        `Complete the two isometry columns to a unitary (Gram-Schmidt, defect ${unitaryError.toExponential(1)}).`,
        2,
        "none",
    );
    yield emit("Append a fresh environment qubit initialized to zero.", 3, "none");
    yield emit("Apply the unitary to system and environment together.", 4, "joint");
    yield emit("Trace out the environment to recover the system state.", 5, "reduced");
    yield emit(
        `Compare with the direct Kraus action: largest difference ${error.toExponential(1)}.`,
        6,
        "direct",
        { matches: error < 1e-9 },
    );
    yield emit("Done: the dilation reproduces the channel exactly.", 7, "direct", {
        done: true,
        reducedNorm: reduced[0]! + reduced[1]!,
    });
}

/** The Stinespring dilation module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A noisy quantum operation looks irreversible, but it can always be seen as a unitary on a bigger space followed by throwing away part of it. The system interacts with a fresh environment, the joint state stays pure and evolves reversibly, and the noise appears only because we cannot see the environment. The Kraus operators are simply the blocks of that unitary indexed by the environment's state.",
        invariants: [
            "The isometry columns are orthonormal, so the completed matrix is unitary.",
            "Tracing the environment out of the dilated state equals the direct Kraus action.",
            "The reduced state has trace one for a normalized input.",
        ],
        correctness:
            "Writing the dilation as U(|psi>|0>) = sum over a of (K_a|psi>)|a> and taking the partial trace over the environment gives sum over a of K_a|psi><psi|K_a dagger, which is exactly the channel. Completeness of the channel guarantees the isometry has orthonormal columns, and any isometry into a larger space extends to a unitary, so the completion step loses nothing.",
        complexityRationale:
            "For a d-dimensional system and an environment of dimension at most d squared, the dilated unitary is d cubed by d cubed in the worst case; here d is two, so every operation is constant size. Storing the joint vector costs O(d^2) and tracing out one subsystem costs O(d^4) in general, constant for a qubit.",
        uses: [
            "Modeling open quantum systems and noise in simulators",
            "Proving that noisy channels admit a unitary description",
            "Error-correction analysis where the environment holds the error syndrome",
        ],
        references: [
            "Stinespring, Positive Functions on C*-Algebras, 1955",
            "Nielsen and Chuang, Quantum Computation and Quantum Information, Chapter 8",
            "Kraus, States, Effects, and Operations, 1983",
        ],
        workedExample:
            "With gamma 0.36 and state (0.6, 0.8), the Kraus operators give reduced entries 0.36 + 0.64 * 0.36 = 0.5904 for 00, 0.4096 for 11, and 0.6 * 0.8 * 0.8 = 0.384 for 01. The dilated joint state is (0.6, 0.64, 0.48, 0), and tracing out the environment returns exactly those three numbers.",
    },
    id: "stinespring-dilation",
    name: "Stinespring Dilation",
    category: "quantum",
    complexity: { time: "O(d^4)", space: "O(d^2)" },
    defaultInput: { gamma: 0.36, state: [0.6, 0.8] },
    visualType: "array",
    run,
    pseudocode: [
        "start with the channel Kraus operators and an input state",
        "embed each Kraus operator as a block of the isometry",
        "complete the isometry columns to a full unitary",
        "append a fresh environment qubit in state zero",
        "apply the unitary to system and environment",
        "trace out the environment to recover the system state",
        "compare the result with the direct channel action",
        "done: the dilation reproduces the channel exactly",
    ],
};

export default module;
