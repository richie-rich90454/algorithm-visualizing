/**
 * iterative-phase-estimation.ts - Iterative (Kitaev) Phase Estimation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Phase estimation recovers the eigenphase phi of a unitary U from
 * U|psi> = e^(2 pi i phi)|psi>. The iterative version uses a single ancilla
 * and estimates the bits of phi one at a time, starting from the least
 * significant bit. In step j it kicks back the phase of U^(2^j), rotates away
 * the bits already learned, and reads the probability that the ancilla
 * measures zero. With an exact phase and exact feedback that probability is
 * either zero or one, so each bit is decided without any sampling noise.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k) controlled evolutions for k bits of phase
 *   Space: O(1) qubits (one ancilla plus the eigenstate)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per phase bit shows the estimate so far (? until measured).
 *   - A bar shows the probability of measuring zero in the current step.
 *   - meta carries the exact phase, the correction, and the estimate.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface IpeInput {
    phaseNumerator?: number;
    bits?: number;
}

function makeEntities(estimate: number[], current: number, p0: number): VisualEntity[] {
    const entities: VisualEntity[] = estimate.map((bit, index) => {
        let state: EntityState = "idle";
        if (index === current) state = "active";
        else if (bit >= 0) state = "sorted";
        return {
            id: `bit-${index}`,
            type: "cell",
            label: `b${index}=${bit < 0 ? "?" : bit}`,
            value: bit,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, bit },
        };
    });
    entities.push({
        id: "p0",
        type: "bar",
        label: `P(0)=${p0.toFixed(3)}`,
        value: p0,
        state: "comparing",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 1, col: 0, p0 },
    });
    return entities;
}

/** The iterative phase estimation generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as IpeInput | null) ?? {};
    const bits = Math.min(8, Math.max(1, Math.floor(Number(task.bits ?? 4)) || 4));
    const modulus = 2 ** bits;
    const numerator =
        typeof task.phaseNumerator === "number"
            ? ((Math.floor(task.phaseNumerator) % modulus) + modulus) % modulus
            : 5;
    const phase = numerator / modulus;
    const estimate = new Array<number>(bits).fill(-1);
    let correction = 0;
    let step = 0;

    const emit = (
        description: string,
        codeLine: number,
        current: number,
        p0: number,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(estimate, current, p0),
            edges: [],
            description,
            codeLineNumber: codeLine,
            layout: "array",
            meta: {
                phase,
                numerator,
                bits,
                estimate: [...estimate],
                correction,
                p0,
                iteration: current,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Prepare one ancilla and an eigenstate whose phase is ${numerator}/${modulus}.`,
        0,
        bits - 1,
        0,
    );

    for (let j = bits - 1; j >= 0; j -= 1) {
        yield emit(`Estimate bit ${j}: the least significant bits come first.`, 1, j, 0);
        yield emit(`Apply the controlled power U^(2^${j}) to kick back the phase.`, 2, j, 0);
        yield emit(
            `Rotate back by the correction ${correction.toFixed(4)} from known bits.`,
            3,
            j,
            0,
        );

        const phaseTimes = (phase - correction) * 2 ** j;
        const p0 = Math.cos(Math.PI * phaseTimes) ** 2;
        yield emit(
            `Interfere the ancilla: the probability of measuring zero is ${p0.toFixed(3)}.`,
            4,
            j,
            p0,
        );

        const bit = p0 > 0.5 ? 0 : 1;
        estimate[j] = bit;
        yield emit(`Read the outcome: bit ${j} is ${bit}.`, 5, j, p0);

        correction += bit * 2 ** -(j + 1);
        yield emit(`Update the correction to ${correction.toFixed(4)} for the next bit.`, 6, j, p0);
    }

    yield emit(
        `Done: the assembled bits ${estimate.join("")} equal the phase ${numerator}/${modulus} to ${bits} bits.`,
        7,
        -1,
        0,
    );
}

/** The iterative phase estimation module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A controlled unitary whose eigenphase is phi writes that phase onto an ancilla as a relative phase. By applying U raised to a power of two and then interfering the ancilla, the phase is magnified until one of its bits decides whether the ancilla ends up in state zero or one. Estimating from the least significant bit upward lets each new bit be corrected by the ones already known, so a single ancilla suffices instead of a whole register.",
        invariants: [
            "After step j the known bits match the true bits at positions greater than j.",
            "The correction equals the phase contributed by the bits already measured.",
            "The residual phase times two to the j is an integer plus half of the current bit, so the zero probability is exactly zero or one.",
        ],
        correctness:
            "Write phi as a binary fraction. Subtracting the correction removes every already-known bit, so the residual has only bits up to j. Multiplying by two to the j gives an integer plus b_j over two. The interference probability of zero is the cosine squared of pi times that quantity, which is one when b_j is zero and zero when b_j is one. The measured bit therefore equals b_j exactly, and by induction all bits are recovered.",
        complexityRationale:
            "There are k steps, one per phase bit, and each uses a single controlled evolution and one ancilla measurement, so the circuit depth is O(k) and the qubit count is constant. The classical bookkeeping of the estimate and correction is O(k) time and O(k) space for the bits.",
        uses: [
            "Early fault-tolerant eigenvalue estimation with limited ancillas",
            "Quantum chemistry and condensed-matter ground-state energies",
            "Calibration routines that characterize a gate's eigenphase",
        ],
        references: [
            "Kitaev, Quantum Measurements and the Abelian Stabilizer Problem, 1995",
            "Nielsen and Chuang, Quantum Computation and Quantum Information, Chapter 5",
            "Svore, Hastings, and Freedman, Faster Phase Estimation, 2014",
        ],
        workedExample:
            "For k = 4 and phi = 5/16 = 0.0101, the first step applies U^8. The phase times eight is 2.5, so the zero probability is cos squared of 2.5 pi, which is zero: bit 3 is one. The correction becomes 1/16. The next step applies U^4 to the residual 4/16, giving probability one and bit 2 equal to zero. Continuing recovers 0, 1, 0, 1 from left to right, which is 5/16.",
    },
    id: "iterative-phase-estimation",
    name: "Iterative Phase Estimation",
    category: "quantum",
    complexity: { time: "O(k) controlled evolutions", space: "O(1) qubits" },
    defaultInput: { phaseNumerator: 5, bits: 4 },
    visualType: "array",
    run,
    pseudocode: [
        "prepare one ancilla and an eigenstate with phase phi",
        "estimate the bits from least significant to most significant",
        "apply a controlled power of U to kick back the phase",
        "rotate back by the bits already known",
        "interfere the ancilla and read the probability of zero",
        "record the measured bit as the next phase bit",
        "update the correction used by the next iteration",
        "done: the assembled bits equal phi to k bits",
    ],
};

export default module;
