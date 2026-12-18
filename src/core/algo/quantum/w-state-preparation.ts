/**
 * w-state-preparation.ts - W-State Preparation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The W state is the equal superposition of every n-qubit basis state with
 * exactly one qubit set: (|100...0> + |010...0> + ... + |00...1>) / sqrt(n).
 * Unlike the Bell or GHZ states it keeps its entanglement after any one qubit
 * is measured, which makes it a standard test case for multipartite
 * entanglement. The circuit applies a ladder of rotations: a rotation on the
 * first qubit, then a rotation on the next qubit controlled on all earlier
 * qubits being zero, and so on. The recursion
 * W(n) = sqrt((n-1)/n) |0> W(n-1) + 1/sqrt(n) |1> |0...0> is exactly what the
 * ladder implements.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n) to simulate the state vector; O(n) gates
 *   Space: O(2^n) for the amplitudes
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per computational basis state, labeled by its bit string.
 *   - Basis states affected by the current controlled rotation turn yellow.
 *   - The final frame is green and checks that every nonzero state has exactly
 *     one excited qubit.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** True when exactly one bit of the index is set. */
function popcount(value: number): number {
    let count = 0;
    let rest = value;
    while (rest > 0) {
        count += rest & 1;
        rest >>= 1;
    }
    return count;
}

/** Basis labels with qubit zero as the most significant bit. */
function label(index: number, n: number): string {
    return index.toString(2).padStart(n, "0");
}

function makeBars(
    amplitudes: number[],
    state: EntityState,
    active: Set<number>,
    n: number,
): VisualEntity[] {
    return amplitudes.map((amplitude, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: label(index, n),
        value: amplitude,
        state: active.has(index) ? "comparing" : state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, basis: label(index, n), weight: popcount(index) },
    }));
}

/** Indices whose control bits are all zero for a target qubit. */
function controlledIndices(n: number, target: number): Set<number> {
    const bit = 1 << (n - 1 - target);
    const highMask = (2 ** n - 1) ^ ((1 << (n - target)) - 1);
    const result = new Set<number>();
    for (let index = 0; index < 2 ** n; index += 1) {
        if ((index & bit) === 0 && (index & highMask) === 0) result.add(index);
    }
    return result;
}

/** One controlled rotation on the target qubit. */
function applyRotation(state: number[], n: number, target: number, theta: number): number[] {
    const next = [...state];
    const bit = 1 << (n - 1 - target);
    const highMask = (2 ** n - 1) ^ ((1 << (n - target)) - 1);
    const cosine = Math.cos(theta / 2);
    const sine = Math.sin(theta / 2);
    for (let index = 0; index < state.length; index += 1) {
        if ((index & bit) !== 0 || (index & highMask) !== 0) continue;
        const a = state[index] ?? 0;
        const b = state[index | bit] ?? 0;
        next[index] = cosine * a - sine * b;
        next[index | bit] = sine * a + cosine * b;
    }
    return next;
}

/** The W-state generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { qubits?: number } | null) ?? {};
    const n = Math.max(2, Math.min(4, Math.floor(Number(task.qubits) || 4)));
    const size = 2 ** n;
    let state: number[] = Array.from({ length: size }, (_, index) => (index === 0 ? 1 : 0));
    let step = 0;

    const metaFor = (extra: Record<string, number | string | boolean | number[]> = {}) => {
        const probabilities = state.map((amplitude) => amplitude * amplitude);
        const support = probabilities.filter((probability) => probability > 1e-12).length;
        const weights = state
            .map((amplitude, index) => (Math.abs(amplitude) > 1e-12 ? popcount(index) : -1))
            .filter((weight) => weight >= 0);
        return {
            n,
            amplitudes: [...state],
            probabilities,
            norm: probabilities.reduce((sum, probability) => sum + probability, 0),
            support,
            singleExcitation: weights.every((weight) => weight === 1),
            ...extra,
        };
    };

    yield {
        stepNumber: step,
        entities: makeBars(state, "idle", new Set(), n),
        edges: [],
        description: `Start from the all-zero state on ${n} qubit(s).`,
        codeLineNumber: 0,
        layout: "array",
        meta: metaFor({ phase: "init" }),
    };
    step += 1;

    for (let k = n; k >= 1; k -= 1) {
        const target = n - k;
        const theta = k === 1 ? Math.PI : 2 * Math.acos(Math.sqrt((k - 1) / k));
        const active = controlledIndices(n, target);

        yield {
            stepNumber: step,
            entities: makeBars(state, "idle", new Set(), n),
            edges: [],
            description: `Rotation ${n - k + 1}: k = ${k}, target qubit ${target}.`,
            codeLineNumber: 1,
            layout: "array",
            meta: metaFor({ phase: "rotation", k, target, theta }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(state, "idle", new Set(), n),
            edges: [],
            description: `Angle ${((theta * 180) / Math.PI).toFixed(2)} degrees keeps sqrt(${k - 1}/${k}) weight on the zero branch.`,
            codeLineNumber: 2,
            layout: "array",
            meta: metaFor({ phase: "angle", k, target, theta }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeBars(state, "idle", active, n),
            edges: [],
            description: `Apply the rotation to qubit ${target} only when qubits 0 through ${target - 1} are zero.`,
            codeLineNumber: 3,
            layout: "array",
            meta: metaFor({ phase: "apply", k, target, theta, affected: active.size }),
        };
        step += 1;

        state = applyRotation(state, n, target, theta);
        yield {
            stepNumber: step,
            entities: makeBars(state, "comparing", new Set(), n),
            edges: [],
            description: `After the rotation the norm is ${metaFor()["norm"].toFixed(6)}; one unit of amplitude moved into the one branch.`,
            codeLineNumber: 4,
            layout: "array",
            meta: metaFor({ phase: "after", k, target, theta }),
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeBars(state, "sorted", new Set(), n),
        edges: [],
        description: `Support check: ${metaFor()["support"]} basis states carry amplitude and each has exactly one excited qubit.`,
        codeLineNumber: 5,
        layout: "array",
        meta: metaFor({ phase: "check" }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(state, "sorted", new Set(), n),
        edges: [],
        description: `W state on ${n} qubit(s): every single-excitation state has amplitude ${(1 / Math.sqrt(n)).toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: metaFor({ phase: "done" }),
    };
}

/** The W-state preparation module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Spread one unit of excitation across the qubits evenly. First decide whether the excitation goes into the first qubit, with probability one over n. If it does not, the remaining n minus one qubits must hold it, so recurse. Each step is a small rotation whose angle is chosen so the zero branch keeps exactly the weight the recursion needs.",
        invariants: [
            "The state vector always has unit norm.",
            "After the rotation for k, the zero branch carries sqrt((k-1)/k) of its previous weight.",
            "Every rotation is applied only on the branch where all earlier qubits are zero.",
        ],
        correctness:
            "Induct on the number of remaining qubits. For k equal to one the rotation is a full flip, placing the excitation deterministically in the last qubit. For k greater than one, the rotation splits the all-zero branch into a zero part with squared weight (k-1)/k and a one part with squared weight 1/k. The zero part is exactly the W state on k minus one qubits by the induction hypothesis, and the one part is the unique state with the earlier qubit excited and the rest zero. Normalizing gives equal amplitude 1/sqrt(n) on each of the n single-excitation states and zero elsewhere.",
        complexityRationale:
            "There are n rotations and each touches at most half of the 2^n amplitudes, so the gate count is O(n) but state-vector simulation costs O(2^n) time and memory. The number of stored amplitudes is exactly 2^n.",
        uses: [
            "Benchmarking multipartite entanglement and quantum networks",
            "Resource states for measurement-based quantum computation",
            "Testing entanglement that survives single-qubit loss",
        ],
        references: [
            "Dur, Vidal, and Cirac, Three Qubits Can Be Entangled in Two Inequivalent Ways, 2000",
            "Nielsen and Chuang, Quantum Computation and Quantum Information, Section 4.6",
        ],
        workedExample:
            "For three qubits the first rotation puts weight 2/3 on |000> and 1/3 on |100>. The second rotation acts only on the |000> branch, splitting it into 1/3 on |000> and 1/3 on |010>. The last rotation flips the remaining |000> weight into |001>. The result has amplitude 1/sqrt(3) on |100>, |010>, and |001>.",
    },
    id: "w-state-preparation",
    name: "W-State Preparation",
    category: "quantum",
    complexity: { time: "O(2^n) simulation", space: "O(2^n)" },
    defaultInput: { qubits: 4 },
    visualType: "array",
    run,
    pseudocode: [
        "initialize the n-qubit register in the all-zero state",
        "for k from n down to one",
        "choose the rotation angle so the zero branch keeps sqrt((k-1)/k) weight",
        "apply the rotation to qubit n-k only when every earlier qubit is zero",
        "this moves one unit of amplitude into the one branch of that qubit",
        "after the last rotation every basis state has exactly one qubit set",
        "done: report the W-state amplitudes",
    ],
};

export default module;
