/**
 * helstrom-state-discrimination.ts - Helstrom Bound for Two Quantum States
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given one copy of a quantum system that is either in state A with prior p or
 * state B with prior 1 - p, the best possible guess comes from the Helstrom
 * measurement. It diagonalizes the operator p rhoA - (1 - p) rhoB, measures in
 * the eigenbasis of the positive eigenvalue, and guesses A on that outcome.
 * The minimum error is exactly half of one minus the trace norm of that
 * operator, so the success probability is half of one plus the trace norm.
 *
 * The states are real pure qubits in the x-z plane, written as
 * (cos(theta/2), sin(theta/2)).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) for a two-dimensional state space
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars show the priors, the overlap, the two eigenvalues, and the optimal
 *     success probability.
 *   - The measurement eigenvector is highlighted, and the final frame is green.
 *   - Metadata carries every intermediate value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface HelstromInput {
    angleA?: number;
    angleB?: number;
    prior?: number;
}

/** Real pure-qubit state (cos(theta/2), sin(theta/2)). */
function pureState(theta: number): [number, number] {
    return [Math.cos(theta / 2), Math.sin(theta / 2)];
}

function makeBars(
    values: number[],
    labels: string[],
    active: number,
    final: boolean,
): VisualEntity[] {
    return values.map((value, index) => {
        let state: EntityState = "idle";
        if (final) state = "sorted";
        else if (index === active) state = "comparing";
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: labels[index] ?? value.toFixed(4),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index },
        };
    });
}

/** The Helstrom discrimination generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HelstromInput | null) ?? {};
    const angleA = Number.isFinite(task.angleA) ? (task.angleA as number) : 0;
    const angleB = Number.isFinite(task.angleB) ? (task.angleB as number) : Math.PI / 2;
    const prior = Math.min(0.999, Math.max(0.001, Number(task.prior ?? 0.5) || 0.5));

    const [ax, az] = pureState(angleA);
    const [bx, bz] = pureState(angleB);
    const overlap = ax * bx + az * bz;

    const l00 = prior * ax * ax - (1 - prior) * bx * bx;
    const l01 = prior * ax * az - (1 - prior) * bx * bz;
    const l11 = prior * az * az - (1 - prior) * bz * bz;
    const trace = l00 + l11;
    const determinant = l00 * l11 - l01 * l01;
    const discriminant = Math.sqrt(Math.max(0, trace * trace - 4 * determinant));
    const lambdaPlus = (trace + discriminant) / 2;
    const lambdaMinus = (trace - discriminant) / 2;
    const traceNorm = Math.abs(lambdaPlus) + Math.abs(lambdaMinus);
    const success = Math.min(1, Math.max(0, (1 + traceNorm) / 2));

    let measurement: [number, number] = [0, 1];
    if (lambdaPlus >= 0 && Math.abs(l01) > 1e-12) {
        const vector: [number, number] = [l01, lambdaPlus - l00];
        const norm = Math.hypot(vector[0], vector[1]);
        measurement = [vector[0] / norm, vector[1] / norm];
    } else if (lambdaPlus >= 0) {
        measurement = l00 >= l11 ? [1, 0] : [0, 1];
    } else {
        measurement = [0, 1];
    }

    const values = [prior, 1 - prior, overlap, lambdaPlus, lambdaMinus, success];
    const labels = [
        `p:${prior.toFixed(3)}`,
        `1-p:${(1 - prior).toFixed(3)}`,
        `F:${overlap.toFixed(4)}`,
        `l+:${lambdaPlus.toFixed(4)}`,
        `l-:${lambdaMinus.toFixed(4)}`,
        `succ:${success.toFixed(4)}`,
    ];
    const meta = (extra: Record<string, number | string | boolean | number[]>) => ({
        prior,
        angleA,
        angleB,
        overlap,
        operator: [l00, l01, l11],
        lambdaPlus,
        lambdaMinus,
        traceNorm,
        success,
        measurement,
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeBars(values, labels, 0, false),
        edges: [],
        description: `Two real qubit states at angles ${angleA.toFixed(3)} and ${angleB.toFixed(3)} with prior ${prior.toFixed(3)}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: meta({ phase: "init" }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(values, labels, 2, false),
        edges: [],
        description: `Overlap <A|B> = ${overlap.toFixed(6)}; orthogonal states are perfectly distinguishable.`,
        codeLineNumber: 1,
        layout: "array",
        meta: meta({ phase: "overlap" }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(values, labels, 3, false),
        edges: [],
        description: `Built the Helstrom operator with entries ${l00.toFixed(4)}, ${l01.toFixed(4)}, ${l11.toFixed(4)}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: meta({ phase: "operator" }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(values, labels, 4, false),
        edges: [],
        description: `Diagonalized it: eigenvalues ${lambdaPlus.toFixed(6)} and ${lambdaMinus.toFixed(6)}.`,
        codeLineNumber: 3,
        layout: "array",
        meta: meta({ phase: "eigenvalues" }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(values, labels, 5, false),
        edges: [],
        description: `Optimal measurement vector (${measurement[0].toFixed(4)}, ${measurement[1].toFixed(4)}) for the positive eigenspace.`,
        codeLineNumber: 4,
        layout: "array",
        meta: meta({ phase: "measurement" }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(values, labels, 5, false),
        edges: [],
        description: `Trace norm ${traceNorm.toFixed(6)} gives success probability ${success.toFixed(6)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: meta({ phase: "success" }),
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(values, labels, -1, true),
        edges: [],
        description: `Done: the Helstrom measurement succeeds with probability ${success.toFixed(6)}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: meta({ phase: "done" }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "When two quantum states overlap, no measurement can tell them apart perfectly. The best you can do is measure along the direction that separates their weighted density matrices. That direction is the eigenvector of the largest positive eigenvalue of the difference, and the leftover ambiguity is captured by the negative eigenvalue.",
        invariants: [
            "The Helstrom operator is Hermitian, so its eigenvalues are real.",
            "The two eigenvalues sum to 2p - 1, the trace of the operator.",
            "The success probability lies between one half and one.",
            "For equal priors it equals half of one plus the square root of one minus the squared overlap.",
        ],
        correctness:
            "For any measurement with projectors, the success probability is the trace of the positive part of the Helstrom operator plus the constant one half, which is maximized by projecting onto its positive eigenspace. The trace norm equals the sum of the absolute eigenvalues, so the formula half of one plus the trace norm is exactly the optimum. A brute-force scan over measurement angles confirms the closed form in the companion test.",
        complexityRationale:
            "A qubit state is a two-by-two matrix, so forming the operator, computing its eigenvalues, and finding the eigenvector all take constant time and space.",
        uses: [
            "Lower bounds for quantum reading and communication",
            "Designing optimal receivers in quantum key distribution",
            "Benchmarking near-optimal measurements in the lab",
        ],
        references: [
            "Helstrom, Quantum Detection and Estimation Theory, 1976",
            "Nielsen and Chuang, Quantum Computation and Quantum Information, Section 2.2",
        ],
        workedExample:
            "For two orthogonal states and equal priors the overlap is zero, the operator has eigenvalues plus and minus one half, and the success probability is one. For two identical states with equal priors the overlap is one, both eigenvalues are zero, and the success probability drops to one half, which is just guessing.",
    },
    id: "helstrom-state-discrimination",
    name: "Helstrom State Discrimination",
    category: "quantum",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { angleA: 0, angleB: Math.PI / 2, prior: 0.5 },
    visualType: "array",
    run,
    pseudocode: [
        "read the two pure states and the prior probability of the first",
        "compute the overlap as the inner product of the state vectors",
        "form the Helstrom operator: prior times density matrix A minus the complement times B",
        "diagonalize it to get the positive and negative eigenvalues",
        "measure in the eigenbasis of the positive eigenvalue",
        "the success probability is one half of one plus the trace norm",
        "done: report the optimal measurement and its success probability",
    ],
};

export default module;
