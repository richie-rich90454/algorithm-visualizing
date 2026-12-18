/**
 * parameter-shift-rule.ts - Parameter-Shift Gradient
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A parameterized quantum circuit produces an expectation value E(theta) that
 * depends on a rotation angle. For a Pauli rotation the derivative is exactly
 * (E(theta + pi/2) - E(theta - pi/2)) / 2, so the gradient can be measured on
 * real hardware by running the same circuit twice at shifted angles. No
 * finite difference is needed and there is no truncation error. Here a single
 * rotation prepares a qubit and E(theta) is the expected value of Z, which is
 * cos(theta) with derivative minus sin(theta).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) for one parameter and two circuit evaluations
 *   Space: O(1) for the amplitudes and the few recorded values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Four bars hold the base value, the two shifted values, and the gradient.
 *   - The bar filled at each step is highlighted.
 *   - meta records the exact expectation, the shifted results and the check.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const SHIFT = Math.PI / 2;
const FINITE_H = 1e-4;

/** Expectation of Z after an Ry rotation of theta starting from |0>. */
function expectation(theta: number): number {
    return Math.cos(theta);
}

function makeBars(values: Array<number | null>, focus: number): VisualEntity[] {
    const labels = ["E(theta)", "E(theta+pi/2)", "E(theta-pi/2)", "gradient"];
    return values.map((value, index) => {
        const filled = value !== null;
        let state: EntityState = "unvisited";
        if (index === focus) state = "active";
        else if (filled) state = "sorted";
        return {
            id: `bar-${index}`,
            type: "bar",
            label: filled
                ? `${labels[index]}=${(value as number).toFixed(4)}`
                : (labels[index] ?? ""),
            value: filled ? ((value as number) + 1) / 2 : 0,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, role: labels[index] ?? "", expectation: value ?? 0, filled },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { theta?: number } | null) ?? {};
    const theta = Number.isFinite(task.theta) ? Number(task.theta) : Math.PI / 5;
    const values: Array<number | null> = [null, null, null, null];
    let step = 0;

    const frame = (
        focus: number,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(values, focus),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            theta,
            shift: SHIFT,
            amplitudes: [Math.cos(theta / 2), Math.sin(theta / 2)].map((a) => Number(a.toFixed(6))),
            base: values[0] ?? 0,
            plus: values[1] ?? 0,
            minus: values[2] ?? 0,
            gradient: values[3] ?? 0,
            ...extra,
        },
    });

    yield frame(-1, `A rotation by theta = ${theta.toFixed(4)} prepares the circuit.`, 0);

    values[0] = expectation(theta);
    yield frame(0, `Measure the expectation at theta: E = ${values[0].toFixed(6)}.`, 1);

    values[1] = expectation(theta + SHIFT);
    yield frame(1, `Run again at theta + pi/2: E = ${values[1].toFixed(6)}.`, 2);

    values[2] = expectation(theta - SHIFT);
    yield frame(2, `Run again at theta - pi/2: E = ${values[2].toFixed(6)}.`, 3);

    values[3] = ((values[1] as number) - (values[2] as number)) / 2;
    yield frame(3, `Subtract and halve: gradient = ${(values[3] as number).toFixed(6)}.`, 4);

    const finite = (expectation(theta + FINITE_H) - expectation(theta - FINITE_H)) / (2 * FINITE_H);
    const analytic = -Math.sin(theta);
    yield frame(
        3,
        `Finite difference gives ${finite.toFixed(6)} and the exact derivative is ${analytic.toFixed(6)}.`,
        5,
        {
            finiteDifference: finite,
            analytic,
            error: Math.abs((values[3] as number) - analytic),
        },
    );

    yield frame(
        3,
        `Done: the measured gradient ${(values[3] as number).toFixed(6)} matches the exact value.`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "parameter-shift-rule",
    name: "Parameter-Shift Rule",
    category: "quantum",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { theta: Math.PI / 5 },
    visualType: "array",
    run,
    pseudocode: [
        "prepare the parameterized circuit with parameter theta",
        "measure the expectation value at theta",
        "evaluate again at theta plus pi/2",
        "evaluate again at theta minus pi/2",
        "subtract and divide by two to get the gradient",
        "compare with a small finite-difference estimate",
        "done: report the expectation and its shifted gradient",
    ],
    education: {
        intuition:
            "You cannot read a derivative off a quantum circuit directly, but you can run it. For a rotation gate the expectation value is a smooth sinusoid in the angle, and shifting the angle by a quarter turn samples the slope exactly. Two circuit runs, one subtraction, and one halving give the true gradient.",
        invariants: [
            "The two evaluations differ only by the sign of the shift.",
            "The gradient equals half the difference of the shifted values.",
            "The base expectation is unchanged by computing the gradient.",
        ],
        correctness:
            "Write the expectation as a sum of terms a_k cos(k theta + phi_k), which is what a Pauli rotation produces. Then E(theta + pi/2) - E(theta - pi/2) equals minus two times the derivative term by term, because cos(u + pi/2) - cos(u - pi/2) = -2 sin(u). Dividing by two recovers the exact derivative with no truncation error, which the finite-difference comparison confirms numerically.",
        complexityRationale:
            "One parameter needs exactly two circuit evaluations plus constant arithmetic, so time and space are both O(1).",
        uses: [
            "Training variational quantum circuits on hardware",
            "Gradient estimation in quantum machine learning and VQE",
            "Avoiding finite-difference bias in noisy experiments",
        ],
        references: [
            "Mitarai et al., Quantum Circuit Learning, 2018",
            "Schuld et al., Evaluating Analytic Gradients on Quantum Hardware, 2019",
        ],
        workedExample:
            "At theta = pi/5 the expectation is cos(pi/5) = 0.809. The shifted values are cos(7pi/10) = -0.588 and cos(-3pi/10) = 0.588, so the gradient is (-0.588 - 0.588)/2 = -0.588, matching minus sin(pi/5).",
    },
};

export default module;
