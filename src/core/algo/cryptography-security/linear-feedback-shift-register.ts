/**
 * linear-feedback-shift-register.ts - Linear Feedback Shift Register
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A linear feedback shift register (LFSR) is a row of bits that shifts one
 * place per step. The bit shifted in is the xor of a fixed subset of the bits,
 * called the taps. The bit shifted out is the keystream. With a primitive tap
 * polynomial and a nonzero seed the register visits every nonzero state before
 * repeating, so a register of length L has period 2^L - 1.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * taps) for the xor of the tap bits
 *   Space: O(L + steps) for the register and the keystream display
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Top row: the register bits; tap positions are magenta.
 *   - Bottom row: the keystream produced so far, one cell per step.
 *   - Metadata reports the feedback bit, the output bit, and the state.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface LfsrInput {
    seed?: number[];
    taps?: number[];
    steps?: number;
}

/** Advance one step: output the last bit, xor the taps, shift right, insert. */
function advance(bits: number[], taps: number[]): { next: number[]; output: number; feedback: number } {
    const output = bits[bits.length - 1] ?? 0;
    const feedback = taps.reduce((acc, tap) => acc ^ (bits[tap] ?? 0), 0);
    return { next: [feedback, ...bits.slice(0, -1)], output, feedback };
}

/** Render the register and the keystream produced so far. */
function makeCells(
    bits: number[],
    taps: number[],
    keystream: number[],
    steps: number,
    activeOutput: boolean,
): VisualEntity[] {
    const cells: VisualEntity[] = bits.map((bit, index) => {
        const isTap = taps.includes(index);
        const state: EntityState = isTap
            ? "pivot"
            : index === bits.length - 1 && activeOutput
              ? "active"
              : "idle";
        return {
            id: `reg-${index}`,
            type: "cell" as const,
            label: String(bit),
            value: bit,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, bit, tap: isTap },
        };
    });
    for (let index = 0; index < steps; index += 1) {
        const bit = keystream[index];
        cells.push({
            id: `out-${index}`,
            type: "cell" as const,
            label: bit === undefined ? "" : String(bit),
            value: bit ?? -1,
            state: bit === undefined ? "unvisited" : "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: index, bit: bit ?? -1 },
        });
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as LfsrInput | null) ?? {};
    const bits = Array.isArray(task.seed) && task.seed.length > 0 ? task.seed.map((b) => (b ? 1 : 0)) : [1, 0, 1, 1];
    const length = bits.length;
    const taps = Array.isArray(task.taps) && task.taps.length > 0
        ? [...new Set(task.taps.map((t) => Math.floor(t)).filter((t) => t >= 0 && t < length))].sort((a, b) => a - b)
        : [length - 1, 0];
    const steps = Math.max(1, Math.min(32, Math.floor(Number(task.steps ?? 12)) || 12));
    const keystream: number[] = [];
    let state = [...bits];
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(state, taps, keystream, steps, false),
        edges: [],
        description: `Loaded a ${length}-bit register with ${state.join("")} and ${taps.length} tap position(s).`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { state: [...state], taps, keystream: "", feedback: 0, output: 0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(state, taps, keystream, steps, false),
        edges: [],
        description: `Tap positions ${taps.join(", ")} are xor-ed together to form the feedback bit.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { state: [...state], taps, keystream: "", feedback: 0, output: 0 },
    };
    step += 1;

    for (let s = 0; s < steps; s += 1) {
        const { next, output, feedback } = advance(state, taps);
        keystream.push(output);
        yield {
            stepNumber: step,
            entities: makeCells(next, taps, keystream, steps, true),
            edges: [],
            description: `Step ${s + 1}: output ${output}, feedback ${feedback}, register becomes ${next.join("")}.`,
            codeLineNumber: 2 + (s % 5),
            layout: "grid",
            meta: {
                state: [...next],
                taps,
                keystream: keystream.join(""),
                feedback,
                output,
            },
        };
        state = next;
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(state, taps, keystream, steps, false),
        edges: [],
        description: `Keystream ${keystream.join("")} produced; the register ends in state ${state.join("")}.`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { state: [...state], taps, keystream: keystream.join(""), feedback: 0, output: keystream[keystream.length - 1] ?? 0 },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Picture a row of bits on a conveyor belt. Each step every bit moves one place, one bit falls off the end as output, and a new bit enters the front. That new bit is the xor of a few chosen positions, so the register's next state is a linear function of its current state. Because there are only finitely many states, the sequence must eventually repeat, and a well-chosen set of taps makes it cycle through every nonzero state.",
        invariants: [
            "The next state is a fixed linear function of the current bits over the field with two elements.",
            "The all-zero state is a fixed point and produces an endless stream of zeros.",
            "From any nonzero state the register stays nonzero because the map is invertible when the last bit is a tap.",
        ],
        correctness:
            "Xor is addition modulo two, so the register update is a linear map on the L-bit state vector. When the tap polynomial is primitive, that map has order 2^L - 1 on the nonzero states. Therefore the sequence of states is a single cycle that returns to the seed only after 2^L - 1 steps, and the output stream repeats with the same period. The xor of the tap bits is computed exactly, so the simulated register matches the recurrence bit for bit.",
        complexityRationale:
            "Each step xor-s together one bit per tap and copies L bits, so a run of s steps costs O(s * (L + taps)) time. The register holds L bits and the displayed keystream holds one cell per step, giving O(L + s) space.",
        uses: [
            "Keystream generation in stream ciphers such as A5/1",
            "Built-in self-test and pseudo-random test patterns in hardware",
            "Scrambling and error-spreading in communication links",
            "Low-cost pseudo-random number generation in embedded devices",
        ],
        references: [
            "Golomb, Shift Register Sequences, 1967",
            "Menezes, van Oorschot, and Vanstone, Handbook of Applied Cryptography, Chapter 6",
        ],
        workedExample:
            "With seed 1011 and taps at positions 3 and 0, the feedback is bit3 xor bit0 = 1 xor 1 = 0. The output is the last bit 1, so the next state is 0101. Repeating this fifteen times returns to 1011, confirming the maximal period 15 for a four-bit primitive polynomial.",
    },
    id: "linear-feedback-shift-register",
    name: "Linear Feedback Shift Register",
    category: "cryptography-security",
    complexity: { time: "O(steps * taps)", space: "O(L + steps)" },
    defaultInput: { seed: [1, 0, 1, 1], taps: [3, 0], steps: 12 },
    visualType: "grid",
    run,
    pseudocode: [
        "load the seed bits into the register",
        "choose tap positions whose bits are xor-ed for feedback",
        "for each requested step",
        "read the output bit from the end of the register",
        "xor the bits at the tap positions to get the feedback bit",
        "shift every bit one place and insert the feedback at the front",
        "append the output bit to the keystream",
        "done: report the keystream and final register state",
    ],
};

export default module;
