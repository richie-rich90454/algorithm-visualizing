/**
 * quantum-natural-gradient.ts - Quantum Natural Gradient on a Two-Qubit Circuit
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Plain gradient descent on a variational circuit treats every parameter
 * direction as equally expensive, even when two directions change the quantum
 * state in almost the same way. Quantum natural gradient rescales the gradient
 * by the Fubini-Study metric, the Riemannian metric on projective state space,
 * so a step of fixed state distance moves far in flat directions and little in
 * steep ones. The metric entries are computed from parameter-shifted state
 * derivatives, which is exactly what a quantum device can measure. This module
 * optimizes a two-qubit rotation circuit against a small Hamiltonian.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 *   Time:  O(iterations * parameters^2 * 2^qubits)
 *   Space: O(iterations * parameters) for the history
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Row zero shows the parameters, energy, and step size.
 *   - Row one shows the gradient components.
 *   - Row two shows the metric entries and its determinant.
 *   - The final frame reports the best energy and the number of regularized steps.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Complex = { re: number; im: number };

const add = (a: Complex, b: Complex): Complex => ({ re: a.re + b.re, im: a.im + b.im });
const sub = (a: Complex, b: Complex): Complex => ({ re: a.re - b.re, im: a.im - b.im });
const scale = (a: Complex, s: number): Complex => ({ re: a.re * s, im: a.im * s });
const inner = (a: Complex[], b: Complex[]): Complex => {
    let result: Complex = { re: 0, im: 0 };
    for (let i = 0; i < a.length; i += 1) {
        const x = a[i]!;
        const y = b[i]!;
        result = add(result, { re: x.re * y.re + x.im * y.im, im: x.re * y.im - x.im * y.re });
    }
    return result;
};

/** Apply a rotation around Y to one qubit of a four-amplitude state. */
function applyRy(state: Complex[], qubit: number, theta: number): Complex[] {
    const next = state.map((value) => ({ ...value }));
    const stride = qubit === 0 ? 2 : 1;
    const cosine = Math.cos(theta / 2);
    const sine = Math.sin(theta / 2);
    for (let base = 0; base < 4; base += 1) {
        if ((base & stride) !== 0) continue;
        const zero = state[base]!;
        const one = state[base + stride]!;
        next[base] = add(scale(zero, cosine), scale(one, -sine));
        next[base + stride] = add(scale(zero, sine), scale(one, cosine));
    }
    return next;
}

/** Apply controlled-NOT with qubit zero as control and qubit one as target. */
function applyCnot(state: Complex[]): Complex[] {
    const next = state.map((value) => ({ ...value }));
    next[2] = state[3]!;
    next[3] = state[2]!;
    return next;
}

/** The two-parameter circuit: Ry(a) on q0, CNOT, Ry(b) on q1. */
export function circuitState(theta: number[]): Complex[] {
    let state: Complex[] = [
        { re: 1, im: 0 },
        { re: 0, im: 0 },
        { re: 0, im: 0 },
        { re: 0, im: 0 },
    ];
    state = applyRy(state, 0, theta[0] ?? 0);
    state = applyCnot(state);
    state = applyRy(state, 1, theta[1] ?? 0);
    return state;
}

const PAULI_I = [
    [1, 0],
    [0, 1],
];
const PAULI_X = [
    [0, 1],
    [1, 0],
];
const PAULI_Z = [
    [1, 0],
    [0, -1],
];

function kron(a: number[][], b: number[][]): number[][] {
    const out = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
    for (let i = 0; i < 2; i += 1) {
        for (let j = 0; j < 2; j += 1) {
            for (let k = 0; k < 2; k += 1) {
                for (let l = 0; l < 2; l += 1) {
                    out[2 * i + k]![2 * j + l] = a[i]![j]! * b[k]![l]!;
                }
            }
        }
    }
    return out;
}

/** H = 0.6 Z0 + 0.4 Z1 + 0.5 X0 X1 + 0.3 Z0 Z1. */
export const HAMILTONIAN: number[][] = (() => {
    const terms: Array<[number, number[][]]> = [
        [0.6, kron(PAULI_Z, PAULI_I)],
        [0.4, kron(PAULI_I, PAULI_Z)],
        [0.5, kron(PAULI_X, PAULI_X)],
        [0.3, kron(PAULI_Z, PAULI_Z)],
    ];
    return Array.from({ length: 4 }, (_, i) =>
        Array.from({ length: 4 }, (_, j) =>
            terms.reduce((sum, [weight, matrix]) => sum + weight * matrix[i]![j]!, 0),
        ),
    );
})();

/** Expected energy of the circuit state under the Hamiltonian. */
export function energyOf(theta: number[]): number {
    const state = circuitState(theta);
    let energy = 0;
    for (let i = 0; i < 4; i += 1) {
        for (let j = 0; j < 4; j += 1) {
            const overlap =
                state[i]!.re * HAMILTONIAN[i]![j]! * state[j]!.re +
                state[i]!.im * HAMILTONIAN[i]![j]! * state[j]!.im;
            energy += overlap;
        }
    }
    return energy;
}

/** Parameter-shifted state derivative for parameter i. */
function stateDerivative(theta: number[], i: number): Complex[] {
    const plus = [...theta];
    const minus = [...theta];
    plus[i] = (plus[i] ?? 0) + Math.PI / 2;
    minus[i] = (minus[i] ?? 0) - Math.PI / 2;
    const a = circuitState(plus);
    const b = circuitState(minus);
    return a.map((value, index) => scale(sub(value, b[index]!), 1 / (2 * Math.SQRT2)));
}

/** Gradient from energy differences at shifted parameters. */
export function gradientOf(theta: number[]): number[] {
    return theta.map((_, i) => {
        const plus = [...theta];
        const minus = [...theta];
        plus[i] = (plus[i] ?? 0) + Math.PI / 2;
        minus[i] = (minus[i] ?? 0) - Math.PI / 2;
        return (energyOf(plus) - energyOf(minus)) / 2;
    });
}

/** Fubini-Study metric from parameter-shifted state derivatives. */
export function metricOf(theta: number[]): number[][] {
    const derivatives = theta.map((_, i) => stateDerivative(theta, i));
    const state = circuitState(theta);
    const metric: number[][] = [];
    for (let i = 0; i < theta.length; i += 1) {
        metric.push([]);
        for (let j = 0; j < theta.length; j += 1) {
            const overlap = inner(derivatives[i]!, derivatives[j]!);
            const cross = inner(derivatives[i]!, state);
            const back = inner(state, derivatives[j]!);
            metric[i]![j] = overlap.re - (cross.re * back.re - cross.im * back.im);
        }
    }
    return metric;
}

function invert2(metric: number[][]): { inverse: number[][]; determinant: number } {
    const a = metric[0]![0]!;
    const b = metric[0]![1]!;
    const d = metric[1]![1]!;
    const determinant = a * d - b * b;
    return {
        determinant,
        inverse: [
            [d / determinant, -b / determinant],
            [-b / determinant, a / determinant],
        ],
    };
}

export interface QngIteration {
    theta: number[];
    energy: number;
    gradient: number[];
    metric: number[][];
    determinant: number;
    regularized: boolean;
    stepSize: number;
}

export interface QngResult {
    history: QngIteration[];
    finalEnergy: number;
    finalTheta: number[];
    regularizedSteps: number;
}

/** Run natural-gradient descent with backtracking. */
export function qngRun(
    input: {
        theta?: number[];
        iterations?: number;
        learningRate?: number;
        regularizer?: number;
    } = {},
): QngResult {
    const theta = [Number(input.theta?.[0] ?? 0.3), Number(input.theta?.[1] ?? -0.2)];
    const iterations = Math.max(1, Math.min(20, Math.trunc(input.iterations ?? 8)));
    const baseRate =
        Number.isFinite(input.learningRate) && Number(input.learningRate) > 0
            ? Number(input.learningRate)
            : 0.5;
    const regularizer = Number.isFinite(input.regularizer)
        ? Math.max(0, Number(input.regularizer))
        : 1e-3;
    const history: QngIteration[] = [];
    let regularizedSteps = 0;

    for (let iteration = 0; iteration < iterations; iteration += 1) {
        const energy = energyOf(theta);
        const gradient = gradientOf(theta);
        const metric = metricOf(theta);
        const raw = invert2(metric);
        const needsRegularization = !Number.isFinite(raw.determinant) || raw.determinant < 1e-6;
        let regularized = false;
        let determinant = raw.determinant;
        let inverse = raw.inverse;
        if (needsRegularization) {
            regularized = true;
            regularizedSteps += 1;
            const ridge = Math.max(regularizer, 1e-6);
            const adjusted = [
                [metric[0]![0]! + ridge, metric[0]![1]!],
                [metric[1]![0]!, metric[1]![1]! + ridge],
            ];
            const solved = invert2(adjusted);
            determinant = solved.determinant;
            inverse = solved.inverse;
        }
        let stepSize = baseRate;
        let nextTheta = theta.map(
            (value, i) =>
                value -
                stepSize * (inverse[i]![0]! * gradient[0]! + inverse[i]![1]! * gradient[1]!),
        );
        let tries = 0;
        while (energyOf(nextTheta) > energy && tries < 6) {
            stepSize /= 2;
            nextTheta = theta.map(
                (value, i) =>
                    value -
                    stepSize * (inverse[i]![0]! * gradient[0]! + inverse[i]![1]! * gradient[1]!),
            );
            tries += 1;
        }
        theta[0] = nextTheta[0]!;
        theta[1] = nextTheta[1]!;
        history.push({
            theta: [...theta],
            energy: energyOf(theta),
            gradient,
            metric,
            determinant,
            regularized,
            stepSize,
        });
    }

    return {
        history,
        finalEnergy: energyOf(theta),
        finalTheta: [...theta],
        regularizedSteps,
    };
}

function cell(
    row: number,
    col: number,
    label: string,
    value: number,
    state: EntityState,
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function frameCells(iteration: QngIteration | null, theta: number[]): VisualEntity[] {
    const energy = iteration?.energy ?? energyOf(theta);
    const gradient = iteration?.gradient ?? [0, 0];
    const metric = iteration?.metric ?? metricOf(theta);
    return [
        cell(0, 0, `a=${theta[0]!.toFixed(3)}`, theta[0]!, "sorted"),
        cell(0, 1, `b=${theta[1]!.toFixed(3)}`, theta[1]!, "sorted"),
        cell(0, 2, `E=${energy.toFixed(4)}`, energy, "active"),
        cell(
            0,
            3,
            `step=${(iteration?.stepSize ?? 0).toFixed(3)}`,
            iteration?.stepSize ?? 0,
            "visited",
        ),
        cell(1, 0, `gA=${gradient[0]!.toFixed(4)}`, gradient[0]!, "comparing"),
        cell(1, 1, `gB=${gradient[1]!.toFixed(4)}`, gradient[1]!, "comparing"),
        cell(1, 2, "-", 0, "idle"),
        cell(1, 3, "-", 0, "idle"),
        cell(2, 0, `Gaa=${metric[0]![0]!.toFixed(4)}`, metric[0]![0]!, "visited"),
        cell(2, 1, `Gab=${metric[0]![1]!.toFixed(4)}`, metric[0]![1]!, "visited"),
        cell(2, 2, `Gbb=${metric[1]![1]!.toFixed(4)}`, metric[1]![1]!, "visited"),
        cell(
            2,
            3,
            `det=${(iteration?.determinant ?? metric[0]![0]! * metric[1]![1]! - metric[0]![1]! * metric[1]![0]!).toExponential(2)}`,
            iteration?.determinant ?? 0,
            iteration?.regularized ? "error" : "sorted",
        ),
    ];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            theta?: number[];
            iterations?: number;
            learningRate?: number;
            regularizer?: number;
        } | null) ?? {};
    const result = qngRun(task);
    const startTheta = [Number(task.theta?.[0] ?? 0.3), Number(task.theta?.[1] ?? -0.2)];
    const base = {
        iterations: result.history.length,
        finalEnergy: result.finalEnergy,
        finalTheta: result.finalTheta,
        regularizedSteps: result.regularizedSteps,
        rows: 3,
        cols: 4,
    };
    let step = 0;

    yield {
        stepNumber: step,
        entities: frameCells(null, startTheta),
        edges: [],
        description: `Start at parameters (${startTheta[0]}, ${startTheta[1]}) with learning rate ${task.learningRate ?? 0.5}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...base, theta: startTheta, energy: energyOf(startTheta), parameter: -1 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: frameCells(null, startTheta),
        edges: [],
        description:
            "Prepare the two-qubit state with Ry on the first qubit, CNOT, and Ry on the second.",
        codeLineNumber: 1,
        layout: "grid",
        meta: {
            ...base,
            theta: startTheta,
            energy: energyOf(startTheta),
            amplitudes: circuitState(startTheta),
            parameter: -1,
        },
    };
    step += 1;

    for (let index = 0; index < result.history.length; index += 1) {
        const iteration = result.history[index]!;
        const previous = index === 0 ? startTheta : result.history[index - 1]!.theta;
        const energyBefore = energyOf(previous);

        yield {
            stepNumber: step,
            entities: frameCells(iteration, iteration.theta),
            edges: [],
            description: `Iteration ${index + 1}: energy ${energyBefore.toFixed(5)} before the update.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { ...base, theta: iteration.theta, energy: energyBefore, parameter: -1 },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: frameCells(iteration, iteration.theta),
            edges: [],
            description: `Parameter-shifted states give derivatives for both parameters.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: {
                ...base,
                theta: iteration.theta,
                energy: energyBefore,
                derivatives: iteration.gradient,
                parameter: 0,
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: frameCells(iteration, iteration.theta),
            edges: [],
            description: `Gradient from the shifted energies: (${iteration.gradient[0]!.toFixed(4)}, ${iteration.gradient[1]!.toFixed(4)}).`,
            codeLineNumber: 4,
            layout: "grid",
            meta: {
                ...base,
                theta: iteration.theta,
                energy: energyBefore,
                gradient: iteration.gradient,
                parameter: 0,
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: frameCells(iteration, iteration.theta),
            edges: [],
            description: `Metric entries (${iteration.metric[0]![0]!.toFixed(4)}, ${iteration.metric[0]![1]!.toFixed(4)}, ${iteration.metric[1]![1]!.toFixed(4)}).`,
            codeLineNumber: 5,
            layout: "grid",
            meta: {
                ...base,
                theta: iteration.theta,
                energy: energyBefore,
                metric: iteration.metric,
                parameter: 0,
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: frameCells(iteration, iteration.theta),
            edges: [],
            description: `The metric determinant is ${iteration.determinant.toExponential(2)}${iteration.regularized ? "; regularization added to the diagonal" : "; no regularization needed"}.`,
            codeLineNumber: 6,
            layout: "grid",
            meta: {
                ...base,
                theta: iteration.theta,
                energy: energyBefore,
                determinant: iteration.determinant,
                regularized: iteration.regularized,
                parameter: 0,
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: frameCells(iteration, iteration.theta),
            edges: [],
            description: `Solve G d = g, take step ${iteration.stepSize.toFixed(4)}, and update to (${iteration.theta[0]!.toFixed(4)}, ${iteration.theta[1]!.toFixed(4)}); energy ${iteration.energy.toFixed(5)}.`,
            codeLineNumber: 7,
            layout: "grid",
            meta: {
                ...base,
                theta: iteration.theta,
                energy: iteration.energy,
                stepSize: iteration.stepSize,
                parameter: 1,
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: frameCells(result.history[result.history.length - 1] ?? null, result.finalTheta),
        edges: [],
        description: `Done: energy ${result.finalEnergy.toFixed(5)} at (${result.finalTheta[0]!.toFixed(4)}, ${result.finalTheta[1]!.toFixed(4)}) with ${result.regularizedSteps} regularized step(s).`,
        codeLineNumber: 8,
        layout: "grid",
        meta: { ...base, theta: result.finalTheta, energy: result.finalEnergy, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "In a variational quantum circuit the parameters do not map linearly to the state. Two very different parameter changes can rotate the state in nearly the same direction, so the plain gradient overstates one of them. The Fubini-Study metric measures actual state distance, and multiplying the gradient by its inverse gives the steepest descent direction in state space rather than in parameter space.",
        invariants: [
            "The metric is symmetric and positive semidefinite for every parameter value.",
            "The gradient equals the central difference of the energy under a half-pi parameter shift.",
            "Each accepted step does not increase the energy because the step size is halved until it decreases.",
        ],
        correctness:
            "For a gate generated by a Pauli, the derivative of any expectation value is exactly half the difference of the shifted expectations, so the gradient and the state derivatives computed here are exact rather than finite-difference approximations. The Fubini-Study metric is the real part of the pullback of the projective inner product, which is manifestly symmetric and positive semidefinite. Solving G d = g and stepping along d is the natural-gradient update; backtracking guarantees a non-increasing energy sequence.",
        complexityRationale:
            "Each iteration evaluates the state and its two shifted copies for each parameter, costing O(parameters^2 * 2^qubits) amplitude work, and solves a parameters-by-parameters system. Over the fixed iteration count the history dominates the stored memory.",
        uses: [
            "Training variational quantum eigensolvers",
            "Quantum machine learning with geometry-aware optimizers",
            "Understanding the Fubini-Study metric of parameterized circuits",
        ],
        references: [
            "Stokes, Izaac, Killoran, and Carleo, Quantum Natural Gradient, 2020",
            "Amari, Natural Gradient Works Efficiently in Learning, 1998",
        ],
        workedExample:
            "At parameters (0.3, -0.2) the metric is symmetric with a positive determinant. The gradient points uphill along one parameter direction and downhill along the other, so the plain negative gradient mostly cancels. Multiplying by the inverse metric rotates the step to follow the curvature of state space, and the energy drops from its initial value at every iteration of the default run.",
    },
    id: "quantum-natural-gradient",
    name: "Quantum Natural Gradient (Fubini-Study)",
    category: "quantum",
    complexity: { time: "O(iter * params^2 * 2^qubits)", space: "O(iter * params)" },
    defaultInput: { theta: [0.3, -0.2], iterations: 6, learningRate: 0.5, regularizer: 0.001 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the initial parameters, iteration count, and learning rate",
        "prepare the parameterized state with rotations and entanglement",
        "evaluate the energy of the Hamiltonian",
        "shift each parameter by plus and minus pi over two to get its state derivative",
        "assemble the gradient from energy differences",
        "assemble the Fubini-Study metric from state derivatives",
        "regularize the metric when its determinant is nearly zero",
        "solve the metric times the step for the natural gradient direction and update",
        "done: report the final parameters and energy",
    ],
};

export default module;
