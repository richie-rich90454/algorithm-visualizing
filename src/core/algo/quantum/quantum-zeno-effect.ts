/**
 * quantum-zeno-effect.ts - Quantum Zeno Effect
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A quantum state rotates away from its starting state, but a projective
 * measurement that finds it unchanged resets it to that eigenstate. Repeating
 * a small rotation followed by a measurement many times therefore freezes the
 * state: the survival probability after k steps is cos^(2k)(theta), which for
 * small theta is close to one even when the total rotation k theta is large.
 * This is the quantum Zeno effect, the basis of Zeno-based search and
 * measurement-driven error suppression.
 *
 * The demo simulates an ideal two-level system with exact real amplitudes.
 * It does not model measurement time, detector error, or decoherence.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps)
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Two bars show the probability of |0> and |1> after each rotation.
 *   - The measurement frame shows the conditioned outcome probabilities.
 *   - meta tracks survival and escape probabilities and the counterfactual
 *     unmeasured rotation.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(probabilities: number[], stage: string): VisualEntity[] {
    return probabilities.map((probability, index) => {
        let state: EntityState = "idle";
        if (stage === "measure") state = index === 0 ? "sorted" : "error";
        else if (stage === "rotate") state = "active";
        return {
            id: `state-${index}`,
            type: "bar" as const,
            label: `|${index}> ${probability.toFixed(4)}`,
            value: probability,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { basis: index, probability },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { angle?: number; steps?: number } | null) ?? {};
    const rawAngle = Number(task.angle ?? 0.1);
    const angle = Math.max(0.001, Math.min(1.5, Number.isFinite(rawAngle) ? rawAngle : 0.1));
    const steps = Math.max(1, Math.min(30, Math.floor(Number(task.steps ?? 20)) || 20));

    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    let survival = 1;
    let step = 0;

    const emit = (
        probabilities: number[],
        stage: string,
        description: string,
        codeLine: number,
        index: number,
    ): VisualFrame => {
        const total = index * angle;
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(probabilities, stage),
            edges: [],
            description,
            codeLineNumber: codeLine,
            layout: "array",
            meta: {
                angle,
                steps,
                stepIndex: index,
                stage,
                survival,
                escape: 1 - survival,
                unmeasuredAngle: total,
                unmeasuredEscape: Math.sin(total) ** 2,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        [1, 0],
        "init",
        `Start in |0>; ${steps} measurement(s) of a ${angle.toFixed(4)} radian rotation each.`,
        0,
        0,
    );

    for (let k = 1; k <= steps; k += 1) {
        yield emit(
            [cos * cos, sin * sin],
            "rotate",
            `Step ${k}: the rotation moves probability ${(sin * sin).toFixed(4)} to |1>.`,
            1,
            k - 1,
        );

        survival *= cos * cos;
        yield emit(
            [cos * cos, sin * sin],
            "measure",
            `Step ${k}: measuring finds |0> with probability ${(cos * cos).toFixed(4)}; cumulative survival is ${survival.toFixed(6)}.`,
            2,
            k,
        );

        yield emit(
            [1, 0],
            "reset",
            `Step ${k}: outcome 0 renormalizes the state back to |0>, ready for the next rotation.`,
            3,
            k,
        );
    }

    const total = steps * angle;
    yield emit(
        [survival, 1 - survival],
        "compare",
        `Measured escape ${(1 - survival).toFixed(6)} versus the unmeasured estimate ${(Math.sin(total) ** 2).toFixed(6)} at total rotation ${total.toFixed(3)}.`,
        4,
        steps,
    );
    yield emit(
        [survival, 1 - survival],
        "done",
        `After ${steps} measurement(s): survival ${survival.toExponential(4)}, measured escape ${(1 - survival).toExponential(4)}, versus unmeasured escape ${(Math.sin(total) ** 2).toExponential(4)} at total rotation ${total.toFixed(3)}.`,
        5,
        steps,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Watching a quantum system closely can stop it from changing. Each measurement that finds the system in its starting state projects it back there, so a tiny rotation has almost no chance to accumulate before it is undone. With many small rotations and measurements the system stays put, while the same total rotation without measurements would move it far away.",
        invariants: [
            "After every measurement the conditioned state is exactly the measured eigenstate.",
            "The survival probability after k steps is the product of the k per-step survival probabilities cos^2(theta).",
            "Survival plus measured escape equals one at every step.",
        ],
        correctness:
            "A rotation R(theta) from |0> gives amplitudes cos(theta) on |0> and sin(theta) on |1>. Measuring in the computational basis yields outcome 0 with probability cos^2(theta); conditioning on that outcome renormalizes the state back to |0>. Since each step restarts from |0>, the steps are independent and the survival probability after k steps is the product cos^(2k)(theta). For fixed total angle T = k theta, small-angle expansion gives cos^(2k)(theta) approximately exp(-T^2 / k), which increases toward one as k grows: more frequent measurement suppresses the escape.",
        complexityRationale:
            "Each step applies a two-by-two rotation and updates a constant number of probabilities, so O(steps) time and O(1) space. The exponential in k comes from the product of per-step survival probabilities, not from extra work per step.",
        uses: [
            "Suppressing transitions with frequent measurement in quantum control",
            "Zeno-based quantum search and state preparation",
            "Understanding measurement-induced dynamics and error suppression",
        ],
        references: [
            "Misra and Sudarshan, The Zeno's Paradox in Quantum Theory, 1977",
            "Itano, Heinzen, Bollinger, and Wineland, Quantum Zeno Effect, 1990",
        ],
        workedExample:
            "With theta = 0.1 and 20 steps, one step survives with probability cos^2(0.1) = 0.9900, so 20 steps survive with 0.9900^20 = 0.818. Without intermediate measurements the total rotation 2 radians would leave only cos^2(2) = 0.173 in |0>: frequent measurement keeps most of the population in place.",
    },
    id: "quantum-zeno-effect",
    name: "Quantum Zeno Effect",
    category: "quantum",
    complexity: { time: "O(steps)", space: "O(1)" },
    defaultInput: { angle: 0.1, steps: 20 },
    visualType: "array",
    run,
    pseudocode: [
        "start in the ground state |0>",
        "apply a small rotation R(theta) putting sin^2(theta) on |1>",
        "measure in the computational basis",
        "on outcome 0 renormalize back to |0> and continue; on 1 the system escaped",
        "accumulate the survival probability and compare with the unmeasured estimate",
        "done: report survival, measured escape, and the measurement count",
    ],
};

export default module;
