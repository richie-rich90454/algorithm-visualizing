/**
 * gimli-permutation.ts - Gimli Permutation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Gimli is a 384-bit permutation designed for cross-platform cryptographic
 * use. Its state is twelve 32-bit words arranged as three rows of four
 * columns. Each of twenty-four rounds applies a nonlinear SP-box to every
 * column, then either a small or a large word swap, and every fourth round
 * mixes in a round constant. The SP-box avoids table lookups: it combines
 * rotations, and, or, and shifts, so implementations run at a constant rate
 * on any platform. Gimli is the core of the Gimli hash and of the Xoodoo-like
 * authenticated ciphers built on it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(rounds) with a constant 24 rounds
 *   Space: O(1) for the twelve-word state
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The three rows are the x, y, and z word banks; columns are grouped.
 *   - The column being mixed is yellow; swapped words are orange; the final
 *     permuted state is green.
 *   - Metadata carries the round number and the current word state.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const ROUNDS = 24;
const ROUND_CONSTANT = 0x9e377900;

interface GimliInput {
    state?: number[];
}

/** Rotate a 32-bit word left by a fixed amount. */
function rotateLeft(value: number, amount: number): number {
    return ((value << amount) | (value >>> (32 - amount))) >>> 0;
}

/** Build the 3 by 4 grid of state words. */
function makeWords(
    state: number[],
    activeColumn: number,
    swapped: Set<number>,
    done: boolean,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < 3; row += 1) {
        for (let col = 0; col < 4; col += 1) {
            const index = row * 4 + col;
            const value = state[index] ?? 0;
            let visual: EntityState = "idle";
            if (done) {
                visual = "sorted";
            } else if (swapped.has(index)) {
                visual = "swapped";
            } else if (col === activeColumn) {
                visual = "comparing";
            }
            entities.push({
                id: `word-${row}-${col}`,
                type: "cell",
                label: value.toString(16).padStart(8, "0"),
                value,
                state: visual,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, word: index, bank: row === 0 ? "x" : row === 1 ? "y" : "z" },
            });
        }
    }
    return entities;
}

/** The Gimli permutation generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as GimliInput | null) ?? {};
    const seed = Array.isArray(task.state)
        ? Array.from({ length: 12 }, (_, index) => (task.state?.[index] ?? 0) >>> 0)
        : [
              0x00000000, 0x11111111, 0x22222222, 0x33333333, 0x44444444, 0x55555555, 0x66666666,
              0x77777777, 0x88888888, 0x99999999, 0xaaaaaaaa, 0xbbbbbbbb,
          ];
    const state = [...seed];

    const meta = (round: number, column: number) => ({
        round,
        column,
        rounds: ROUNDS,
        state: [...state],
    });

    yield {
        stepNumber: 0,
        entities: makeWords(state, -1, new Set(), false),
        edges: [],
        description: "Loaded twelve 32-bit words into the 3 by 4 Gimli state.",
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(ROUNDS + 1, -1),
    };

    let step = 1;
    for (let round = ROUNDS; round >= 1; round -= 1) {
        yield {
            stepNumber: step,
            entities: makeWords(state, -1, new Set(), false),
            edges: [],
            description: `Round ${ROUNDS - round + 1} of ${ROUNDS} begins.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: meta(round, -1),
        };
        step += 1;

        const rotatedX = [0, 0, 0, 0];
        const rotatedY = [0, 0, 0, 0];
        for (let col = 0; col < 4; col += 1) {
            rotatedX[col] = rotateLeft(state[col] ?? 0, 24);
            rotatedY[col] = rotateLeft(state[4 + col] ?? 0, 9);
        }
        yield {
            stepNumber: step,
            entities: makeWords(state, -1, new Set(), false),
            edges: [],
            description: "Rotated x left by 24 and y left by 9 in every column.",
            codeLineNumber: 2,
            layout: "grid",
            meta: meta(round, -1),
        };
        step += 1;

        for (let col = 0; col < 4; col += 1) {
            const x = rotatedX[col] ?? 0;
            const y = rotatedY[col] ?? 0;
            const z = state[8 + col] ?? 0;
            state[8 + col] = (x ^ (z << 1) ^ ((y & z) << 2)) >>> 0;
            state[4 + col] = (y ^ x ^ ((x | z) << 1)) >>> 0;
            state[col] = (z ^ y ^ ((x & y) << 3)) >>> 0;
        }
        yield {
            stepNumber: step,
            entities: makeWords(state, -1, new Set(), false),
            edges: [],
            description: "Applied the nonlinear SP-box to all four columns.",
            codeLineNumber: 3,
            layout: "grid",
            meta: meta(round, -1),
        };
        step += 1;

        if (round % 4 === 0) {
            [state[0], state[1]] = [state[1] ?? 0, state[0] ?? 0];
            [state[2], state[3]] = [state[3] ?? 0, state[2] ?? 0];
            state[0] = ((state[0] ?? 0) ^ (ROUND_CONSTANT | round)) >>> 0;
            yield {
                stepNumber: step,
                entities: makeWords(state, -1, new Set([0, 1, 2, 3]), false),
                edges: [],
                description: `Small swap and round constant 0x${(ROUND_CONSTANT | round).toString(16)} mixed in.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: meta(round, -1),
            };
            step += 1;
        } else if (round % 4 === 2) {
            [state[0], state[2]] = [state[2] ?? 0, state[0] ?? 0];
            [state[1], state[3]] = [state[3] ?? 0, state[1] ?? 0];
            yield {
                stepNumber: step,
                entities: makeWords(state, -1, new Set([0, 1, 2, 3]), false),
                edges: [],
                description: "Large swap exchanged the outer word pairs.",
                codeLineNumber: 4,
                layout: "grid",
                meta: meta(round, -1),
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeWords(state, -1, new Set(), true),
        edges: [],
        description: `After ${ROUNDS} rounds the permuted state is ${state.map((w) => w.toString(16).padStart(8, "0")).join(" ")}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { ...meta(0, -1), done: true },
    };
}

/** The Gimli permutation module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of the state as a 3 by 4 sheet of 32-bit words. One round twists each column with cheap bit operations, then shuffles whole columns so that information from every word spreads across the sheet. Twenty-four rounds spread any single-bit change to the entire state.",
        invariants: [
            "The state always holds exactly twelve 32-bit words.",
            "Every round is invertible, so the whole permutation is a bijection.",
            "Rotations, and, or, and shifts never read outside the 32-bit word.",
        ],
        correctness:
            "Each round is a composition of bijections: the SP-box is invertible on a column, the word swaps are permutations, and xoring a constant is reversible. A composition of bijections is a bijection, so Gimli maps distinct inputs to distinct outputs. The diffusion argument shows that after enough rounds a change in one input bit affects every output bit, which is the design goal rather than a correctness condition.",
        complexityRationale:
            "Every round touches each of the twelve words a constant number of times, and the number of rounds is fixed at twenty-four, so both time and space are constant with respect to input size.",
        uses: [
            "Building block for the Gimli hash and MAC",
            "Permutation core for lightweight AEAD modes",
            "Constant-time cryptographic code without lookup tables",
        ],
        references: [
            "Bernstein et al., Gimli: A Cross-Platform Permutation, CHES 2017",
            "NIST Lightweight Cryptography project submissions that reuse Gimli components",
        ],
        workedExample:
            "Start with a state whose first column is x=0, y=0, z=0. After the SP-box the column stays zero, but the round constant injected every fourth round makes the state nonzero and keeps the permutation from collapsing on structured inputs.",
    },
    id: "gimli-permutation",
    name: "Gimli Permutation",
    category: "cryptography-security",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { state: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
    visualType: "grid",
    run,
    pseudocode: [
        "load the twelve 32-bit words of the state",
        "repeat for round equal to 24 down to 1",
        "for each of the four columns rotate x left 24 and y left 9",
        "mix the column: update z, then y, then x with shifted xor terms",
        "every fourth round swap words and xor a round constant; every second round swap the outer pairs",
        "done: return the permuted twelve-word state",
    ],
};

export default module;
