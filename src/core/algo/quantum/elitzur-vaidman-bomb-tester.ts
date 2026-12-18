/**
 * elitzur-vaidman-bomb-tester.ts - Elitzur-Vaidman Bomb Tester
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A bomb is armed if it would explode when a photon passes through one arm of
 * a Mach-Zehnder interferometer. Without the bomb the two beam splitters
 * cancel, so the photon always leaves through the bright port. With the bomb,
 * a photon that reaches the armed arm may detonate it. If it does not explode,
 * the surviving photon interferes differently and can click the dark port,
 * which never clicks when no bomb is present. A dark-port click therefore
 * proves the bomb is armed without having exploded it: an interaction-free
 * measurement.
 *
 * The demo tracks the exact branch probabilities of an ideal photon and an
 * ideal bomb. It does not model detector inefficiency, photon loss, or a real
 * explosive, and the beam splitters are balanced 50/50.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds) arithmetic on two amplitudes
 *   Space: O(1) state
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Two bars show the probability in the upper and lower interferometer
 *     paths at each stage.
 *   - The armed arm turns red at the bomb stage.
 *   - meta carries amplitudes, cumulative explosion and detection
 *     probabilities, and the final decision.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function hadamard(a: number[]): number[] {
    const inverse = Math.SQRT1_2;
    const x = a[0] ?? 0;
    const y = a[1] ?? 0;
    return [(x + y) * inverse, (x - y) * inverse];
}

function makeBars(amplitudes: number[], stage: string, decision: string): VisualEntity[] {
    return amplitudes.map((amplitude, index) => {
        const probability = amplitude * amplitude;
        let state: EntityState = "idle";
        if (stage === "bomb" && index === 1 && decision === "pending") state = "error";
        else if (stage === "detectors" && index === 1 && decision === "detected") state = "sorted";
        else if (stage === "detectors") state = "comparing";
        else if (stage === "bs") state = "active";
        return {
            id: `mode-${index}`,
            type: "bar" as const,
            label: `${index === 0 ? "upper" : "lower"} ${probability.toFixed(3)}`,
            value: probability,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { mode: index, amplitude, probability },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rounds?: number; armed?: boolean } | null) ?? {};
    const rounds = Math.max(1, Math.min(6, Math.floor(Number(task.rounds ?? 3)) || 3));
    const armed = task.armed !== false;

    let amplitudes = [1, 0];
    let remaining = 1;
    let exploded = 0;
    let detected = 0;
    let decision: "pending" | "detected" | "not-armed" = "pending";
    let step = 0;

    const emit = (
        description: string,
        codeLine: number,
        stage: string,
        round: number,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(amplitudes, stage, decision),
            edges: [],
            description,
            codeLineNumber: codeLine,
            layout: "array",
            meta: {
                rounds,
                round,
                armed,
                stage,
                amplitudes: [...amplitudes],
                modeProbabilities: amplitudes.map((a) => a * a),
                exploded,
                detected,
                pending: remaining,
                decision,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Photon starts in the upper path; the bomb is ${armed ? "armed" : "absent"}.`,
        0,
        "init",
        0,
    );

    for (let round = 1; round <= rounds; round += 1) {
        amplitudes = [1, 0];
        amplitudes = hadamard(amplitudes);
        yield emit(
            `Round ${round}: the first balanced beam splitter puts the photon on both paths.`,
            1,
            "bs",
            round,
        );

        if (armed) {
            const explosion = remaining * (amplitudes[1] ?? 0) ** 2;
            exploded += explosion;
            remaining -= explosion;
            amplitudes = [1, 0];
            yield emit(
                `Round ${round}: the armed bomb interacts with the lower path and explodes with probability ${explosion.toFixed(4)}; conditioning on survival resets the photon to the upper path.`,
                2,
                "bomb",
                round,
            );
        } else {
            yield emit(
                `Round ${round}: no bomb is present, so the lower path is undisturbed.`,
                2,
                "bomb",
                round,
            );
        }

        amplitudes = hadamard(amplitudes);
        yield emit(
            `Round ${round}: the second beam splitter recombines the paths.`,
            3,
            "bs",
            round,
        );

        const pBright = remaining * (amplitudes[0] ?? 0) ** 2;
        const pDark = remaining * (amplitudes[1] ?? 0) ** 2;
        detected += pDark;
        remaining = pBright;
        if (pDark > 1e-12) decision = "detected";
        yield emit(
            armed
                ? `Round ${round}: the bright detector fires with probability ${pBright.toFixed(4)} and the dark detector with ${pDark.toFixed(4)}. A dark click certifies the bomb without exploding it.`
                : `Round ${round}: without a bomb the dark detector never fires (probability ${pDark.toFixed(4)}).`,
            4,
            "detectors",
            round,
        );
    }

    if (decision === "pending") decision = armed ? "pending" : "not-armed";
    yield emit(
        armed
            ? `Stopped after the trial budget: exploded ${exploded.toFixed(4)}, detected ${detected.toFixed(4)}, still inconclusive ${remaining.toFixed(4)}.`
            : `The dark port never clicked, consistent with an absent bomb; pending probability ${remaining.toFixed(4)}.`,
        5,
        "done",
        rounds,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Interference can reveal that something is in one arm of an interferometer even when the photon never touches it. Without an obstacle the two paths cancel at the dark detector. An armed bomb acts like an obstacle on one path: if it does not explode, the photon must have taken the other path, and the recombination no longer cancels at the dark detector. A dark click is therefore proof of an armed bomb obtained without an explosion.",
        invariants: [
            "The total probability of exploded, detected, and still-pending outcomes is one after every round.",
            "The dark detector never fires when the bomb is absent.",
            "A dark-port click can only occur on a branch where the bomb did not explode.",
        ],
        correctness:
            "With no bomb the two beam splitters compose to the identity, so the photon stays in the upper path and the dark output has zero amplitude. With an armed bomb, the lower-path amplitude is either absorbed by an explosion or removed by conditioning on survival. The surviving state is the upper path, which the second splitter maps to equal amplitudes on both outputs, so the dark port clicks with probability one half in that branch. Since the dark port is silent without a bomb, its click certifies the bomb, and the photon that certifies it was never absorbed.",
        complexityRationale:
            "Each round applies two constant-size beam-splitter transforms and updates four probabilities, so the work is O(rounds) with O(1) state. The cumulative dark-click probability after k rounds is one third of one minus one quarter to the k, while the explosion probability approaches two thirds.",
        uses: [
            "The canonical example of interaction-free measurement",
            "Counterfactual communication and interrogation protocols",
            "Teaching how measurement and interference extract information",
        ],
        references: [
            "Elitzur and Vaidman, Quantum Mechanical Interaction-Free Measurements, 1993",
            "Kwiat, Weinfurter, Herzog, Zeilinger, and Kasevich, Interaction-Free Measurement, 1995",
        ],
        workedExample:
            "One round with an armed bomb: the first splitter makes both paths equally likely. The bomb explodes with probability one half. If it survives, the photon is in the upper path and the second splitter sends it to the bright or dark detector with probability one quarter each. A dark click proves the bomb was armed and cost no explosion.",
    },
    id: "elitzur-vaidman-bomb-tester",
    name: "Elitzur-Vaidman Bomb Tester",
    category: "quantum",
    complexity: { time: "O(rounds)", space: "O(1)" },
    defaultInput: { rounds: 3, armed: true },
    visualType: "array",
    run,
    pseudocode: [
        "start the photon in the upper path of the interferometer",
        "send it through the first balanced beam splitter",
        "the bomb interacts with the lower path and may explode; condition on survival",
        "send the state through the second balanced beam splitter",
        "record detector clicks: the dark port certifies the bomb without exploding it",
        "repeat while inconclusive; done: report explosion and detection probabilities",
    ],
};

export default module;
