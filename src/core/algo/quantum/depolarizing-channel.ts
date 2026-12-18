/**
 * depolarizing-channel.ts - The Single-Qubit Depolarizing Channel
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A depolarizing channel leaves a qubit untouched with probability 1 - p and
 * replaces it by the maximally mixed state with probability p. Written as a
 * map on density matrices it is D(rho) = (1 - p) rho + p I/2, so the Bloch
 * vector simply shrinks by the factor 1 - p while the trace stays one. The
 * channel is the standard model of symmetric quantum noise: at p = 1 every
 * input becomes the maximally mixed state and no information survives.
 *
 * This module tracks a pure qubit state through a list of probabilities and
 * reports the density matrix, its eigenvalues, and its purity at each step.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) per probability for a single qubit
 *   Space: O(1) for the state and its two eigenvalues
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Five bars show the Bloch components x, y, z, the vector length, and the
 *     purity.
 *   - Scaling frames are yellow; verification frames are green.
 *   - The density matrix and eigenvalues are reported in the metadata.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Vector = [number, number, number];

/** Bloch vector of the pure state with the given angles. */
function blochVector(theta: number, phi: number): Vector {
    return [Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta)];
}

function length(vector: Vector): number {
    return Math.sqrt(vector[0] * vector[0] + vector[1] * vector[1] + vector[2] * vector[2]);
}

/** Purity Tr(rho^2) = (1 + |r|^2) / 2. */
function purity(vector: Vector): number {
    const norm = length(vector);
    return (1 + norm * norm) / 2;
}

/** Rebuild the density matrix from a Bloch vector, split into real and imaginary parts. */
function densityMatrix(vector: Vector): { re: number[][]; im: number[][] } {
    const [x, y, z] = vector;
    return {
        re: [
            [(1 + z) / 2, x / 2],
            [x / 2, (1 - z) / 2],
        ],
        im: [
            [0, -y / 2],
            [y / 2, 0],
        ],
    };
}

/** Eigenvalues of a qubit state are (1 plus or minus |r|) / 2. */
function eigenvalues(vector: Vector): [number, number] {
    const norm = length(vector);
    return [(1 + norm) / 2, (1 - norm) / 2];
}

function makeBars(vector: Vector, state: EntityState): VisualEntity[] {
    const values = [vector[0], vector[1], vector[2], length(vector), purity(vector)];
    const names = ["x", "y", "z", "|r|", "purity"];
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${names[index]}=${value.toFixed(3)}`,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, component: names[index] ?? "" },
    }));
}

function stateMeta(vector: Vector, p: number) {
    const matrix = densityMatrix(vector);
    const eigen = eigenvalues(vector);
    return {
        p,
        bloch: [...vector],
        length: length(vector),
        purity: purity(vector),
        trace: matrix.re[0]![0]! + matrix.re[1]![1]!,
        eigenvalues: eigen,
        matrixRe: matrix.re,
        matrixIm: matrix.im,
    };
}

/** The depolarizing channel generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { theta?: number; phi?: number; probabilities?: unknown } | null) ?? {};
    const theta = typeof task.theta === "number" ? task.theta : Math.PI / 3;
    const phi = typeof task.phi === "number" ? task.phi : Math.PI / 4;
    const probabilities = Array.isArray(task.probabilities)
        ? task.probabilities
              .map((value) => Number(value))
              .filter((value) => Number.isFinite(value))
              .map((value) => Math.max(0, Math.min(1, value)))
        : [0, 0.25, 0.5, 0.75, 1];

    const initial = blochVector(theta, phi);
    let step = 0;

    yield {
        stepNumber: step++,
        entities: makeBars(initial, "idle"),
        edges: [],
        description: `Pure qubit state with angles theta = ${theta.toFixed(4)} and phi = ${phi.toFixed(4)}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...stateMeta(initial, 0), theta, phi, phase: "initial" },
    };

    yield {
        stepNumber: step++,
        entities: makeBars(initial, "visited"),
        edges: [],
        description: `Its Bloch vector is (${initial.map((value) => value.toFixed(3)).join(", ")}) with length one and purity one.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { ...stateMeta(initial, 0), theta, phi, phase: "read" },
    };

    yield {
        stepNumber: step++,
        entities: makeBars(initial, "idle"),
        edges: [],
        description: `Apply the channel for each probability in [${probabilities.join(", ")}].`,
        codeLineNumber: 2,
        layout: "array",
        meta: { ...stateMeta(initial, 0), theta, phi, probabilities, phase: "loop" },
    };

    for (const p of probabilities) {
        const scaled: Vector = [initial[0] * (1 - p), initial[1] * (1 - p), initial[2] * (1 - p)];
        yield {
            stepNumber: step++,
            entities: makeBars(scaled, "comparing"),
            edges: [],
            description: `With p = ${p} the Bloch vector is scaled by ${(1 - p).toFixed(3)} to length ${length(scaled).toFixed(3)}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { ...stateMeta(scaled, p), phase: "scale" },
        };

        yield {
            stepNumber: step++,
            entities: makeBars(scaled, "comparing"),
            edges: [],
            description: `Equivalently D(rho) = (1 - p) rho + p I/2, mixing the state with the maximally mixed state.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { ...stateMeta(scaled, p), phase: "mix" },
        };

        const eigen = eigenvalues(scaled);
        const meta = stateMeta(scaled, p);
        const traceOk = Math.abs(meta.trace - 1) <= 1e-9;
        const positive = eigen[1] >= -1e-9;
        yield {
            stepNumber: step++,
            entities: makeBars(scaled, traceOk && positive ? "sorted" : "error"),
            edges: [],
            description: `Trace ${meta.trace.toFixed(3)}, eigenvalues ${eigen.map((value) => value.toFixed(3)).join(" and ")}, purity ${purity(scaled).toFixed(3)}; trace ${traceOk ? "ok" : "drifted"}, positivity ${positive ? "ok" : "violated"}.`,
            codeLineNumber: 5,
            layout: "array",
            meta: { ...meta, traceOk, positive, phase: "check" },
        };
    }

    const lastP = probabilities[probabilities.length - 1] ?? 0;
    const finalVector: Vector = [
        initial[0] * (1 - lastP),
        initial[1] * (1 - lastP),
        initial[2] * (1 - lastP),
    ];
    yield {
        stepNumber: step,
        entities: makeBars(finalVector, "sorted"),
        edges: [],
        description:
            lastP === 1
                ? `Done: at p = 1 the state is maximally mixed with purity 0.5 and no Bloch vector remains.`
                : `Done: at the last p = ${lastP} the Bloch vector has length ${length(finalVector).toFixed(3)} and purity ${purity(finalVector).toFixed(3)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { ...stateMeta(finalVector, lastP), phase: "done", done: true },
    };
}

/** The depolarizing channel module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Imagine a noisy device that either passes a qubit through unchanged or throws it away and returns a completely random one. Averaged over both outcomes the state is blended with the maximally mixed state, so every direction of the Bloch sphere shrinks by the same factor. The trace cannot change, but the purity falls until nothing but the center remains.",
        invariants: [
            "The trace of the density matrix stays equal to one.",
            "Both eigenvalues stay nonnegative, so the output is a valid state.",
            "The Bloch vector is multiplied by exactly 1 - p.",
            "Purity (1 + |r|^2) / 2 never increases for p between zero and one.",
        ],
        correctness:
            "Writing rho = (I + r . sigma) / 2 gives the Bloch vector r. The channel maps rho to (1 - p) rho + p I/2, and since I/2 corresponds to the zero vector, the new Bloch vector is exactly (1 - p) r. The eigenvalues of (I + r' . sigma)/2 are (1 plus or minus |r'|)/2, which stay nonnegative because |r'| is at most one. The trace is always one because the Pauli matrices are traceless.",
        complexityRationale:
            "A single qubit has a fixed two-by-two matrix, so each probability costs a constant number of arithmetic operations and a constant amount of storage.",
        uses: [
            "Modeling symmetric gate and memory noise in quantum circuits",
            "Error-mitigation studies before extrapolation to zero noise",
            "Teaching the difference between unitary gates and non-unitary channels",
        ],
        references: [
            "Nielsen and Chuang, Quantum Computation and Quantum Information, Chapter 8",
            "Preskill, Lecture Notes on Quantum Computation, noise and channels chapters",
        ],
        workedExample:
            "Starting from |0> the Bloch vector is (0, 0, 1). With p = 0.5 it becomes (0, 0, 0.5), the density matrix diag(0.75, 0.25), eigenvalues 0.75 and 0.25, and purity 0.625. With p = 1 the vector is zero, the matrix is I/2, and the purity is 0.5.",
    },
    id: "depolarizing-channel",
    name: "Depolarizing Channel",
    category: "quantum",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { theta: Math.PI / 3, phi: Math.PI / 4, probabilities: [0, 0.25, 0.5, 0.75, 1] },
    visualType: "array",
    run,
    pseudocode: [
        "represent the qubit state by its two-by-two density matrix",
        "read the Bloch vector from the matrix",
        "for each depolarizing probability p",
        "scale the Bloch vector by one minus p",
        "equivalently mix the state with the maximally mixed state",
        "rebuild the matrix and check the trace and the nonnegative eigenvalues",
        "done: report the output states and their purity",
    ],
};

export default module;
