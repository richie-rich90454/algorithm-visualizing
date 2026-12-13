/**
 * lai-massey-scheme.ts - The Lai-Massey Round Structure
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Lai-Massey is an alternative to the Feistel network used by ciphers such as
 * IDEA and FOX. A block is split into two halves L and R. Each round evaluates
 * a keyed function on the difference L - R and adds the result into BOTH
 * halves. Because the same value is added to both halves, the difference
 * survives the round, which is exactly what makes the round invertible: the
 * decryptor recomputes the difference from the ciphertext, rebuilds the same
 * round value, and subtracts it.
 *
 * This teaching model uses 8-bit halves, four rounds, and a small nonlinear
 * round function, so the structure is visible rather than buried in a cipher.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(r) for r rounds, each with constant work
 *   Space: O(1) for the two halves and the round keys
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Two bars show the left and right halves after every operation.
 *   - COMPARING marks the difference and the round-function evaluation.
 *   - ACTIVE marks the halves being updated; SORTED marks a finished round.
 *   - meta reports the round, phase, difference, and round value.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const ROUNDS = 4;

/** Fixed nonlinear mix of the half difference and the round key. */
function roundFunction(difference: number, key: number): number {
    let value = (difference + key) & 0xff;
    value ^= value >>> 3;
    value = Math.imul(value, 0x45) & 0xff;
    value ^= value >>> 4;
    return (value + (difference ^ key)) & 0xff;
}

/** Four 8-bit round keys taken from rotated windows of the 16-bit key. */
function roundKeys(key: number): number[] {
    return Array.from({ length: ROUNDS }, (_, round) => (key >>> ((round * 3) % 16)) & 0xff);
}

/** Difference modulo 256, always in 0..255. */
function difference(left: number, right: number): number {
    return ((left - right) % 256 + 256) % 256;
}

function hex4(value: number): string {
    return value.toString(16).padStart(4, "0");
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { block?: number; key?: number } | null) ?? {};
    const block = typeof task.block === "number" && Number.isFinite(task.block) ? task.block & 0xffff : 0x1234;
    const key = typeof task.key === "number" && Number.isFinite(task.key) ? task.key & 0xffff : 0xabcd;
    const keys = roundKeys(key);

    let left = block >>> 8;
    let right = block & 0xff;
    let cipher = 0;
    let recovered = 0;
    let step = 0;

    const bars = (state: EntityState): VisualEntity[] => [
        {
            id: "left",
            type: "bar",
            label: `L=${left}`,
            value: left,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { half: "left" },
        },
        {
            id: "right",
            type: "bar",
            label: `R=${right}`,
            value: right,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { half: "right" },
        },
    ];

    const frame = (
        description: string,
        codeLineNumber: number,
        round: number,
        phase: string,
        mixed: number,
        delta: number,
        state: EntityState = "idle",
    ): VisualFrame => {
        const activeKey = phase === "decrypt" ? keys[ROUNDS - 1 - round] ?? 0 : keys[round] ?? 0;
        return {
            stepNumber: step,
            entities: bars(state),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                round,
                phase,
                left,
                right,
                difference: delta,
                mixed,
                key: activeKey,
                cipher,
                recovered,
                rounds: ROUNDS,
            },
        };
    };

    const emit = (frameToEmit: VisualFrame): VisualFrame => {
        step += 1;
        return frameToEmit;
    };

    yield emit(frame(
        `Split block 0x${hex4(block)} into halves L=${left} and R=${right}.`,
        0,
        -1,
        "encrypt",
        -1,
        difference(left, right),
    ));

    for (let round = 0; round < ROUNDS; round += 1) {
        const roundKey = keys[round] ?? 0;
        yield emit(frame(
            `Round ${round}: use subkey k_${round} = ${roundKey}.`,
            1,
            round,
            "encrypt",
            -1,
            difference(left, right),
            "highlight",
        ));
        const delta = difference(left, right);
        yield emit(frame(
            `Round ${round}: compute the difference d = (L - R) mod 256 = ${delta}.`,
            2,
            round,
            "encrypt",
            -1,
            delta,
            "comparing",
        ));
        const mixed = roundFunction(delta, roundKey);
        yield emit(frame(
            `Round ${round}: evaluate T = F(${delta}, ${roundKey}) = ${mixed}.`,
            3,
            round,
            "encrypt",
            mixed,
            delta,
            "comparing",
        ));
        left = (left + mixed) & 0xff;
        right = (right + mixed) & 0xff;
        yield emit(frame(
            `Round ${round}: add T into both halves to get L=${left}, R=${right}.`,
            4,
            round,
            "encrypt",
            mixed,
            delta,
            "active",
        ));
        const after = difference(left, right);
        yield emit(frame(
            `Round ${round}: the difference is still ${after}, so the round is invertible.`,
            5,
            round,
            "encrypt",
            mixed,
            after,
            "sorted",
        ));
    }

    cipher = (left << 8) | right;
    yield emit(frame(
        `Ciphertext 0x${hex4(cipher)}; decrypt by replaying the inverse rounds with the subkeys reversed.`,
        6,
        -1,
        "decrypt",
        -1,
        difference(left, right),
        "highlight",
    ));

    for (let round = 0; round < ROUNDS; round += 1) {
        const roundKey = keys[ROUNDS - 1 - round] ?? 0;
        const delta = difference(left, right);
        const mixed = roundFunction(delta, roundKey);
        left = (left - mixed + 256) & 0xff;
        right = (right - mixed + 256) & 0xff;
        yield emit(frame(
            `Decrypt round ${round}: subtract T = F(${delta}, ${roundKey}) = ${mixed} from both halves.`,
            6,
            round,
            "decrypt",
            mixed,
            delta,
            "active",
        ));
    }

    recovered = (left << 8) | right;
    yield emit(frame(
        `Done: recovered 0x${hex4(recovered)} from ciphertext 0x${hex4(cipher)}.`,
        7,
        -1,
        "decrypt",
        -1,
        difference(left, right),
        "sorted",
    ));
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A Feistel round keeps one half untouched and scrambles the other. Lai-Massey does something subtly different: it measures the difference between the halves, turns that difference into a keyed value, and adds the value to both halves. The difference is unchanged, so the decryptor can measure the same difference from the ciphertext and undo the round exactly.",
        invariants: [
            "The difference (L - R) mod 256 is identical before and after every round.",
            "The round value T depends only on that difference and the round key.",
            "Adding T to both halves is reversed by subtracting the same T.",
        ],
        correctness:
            "After a round, L' - R' = (L + T) - (R + T) = L - R, so the difference is preserved. The decryptor computes T from that same difference and key, subtracts it from both halves, and recovers L and R exactly. Replaying the rounds with the subkeys in reverse order therefore inverts the whole cipher, independent of whether F is invertible.",
        complexityRationale:
            "Each round performs a constant number of arithmetic and bit operations on 8-bit values, so r rounds cost O(r) time. The state is two halves plus one key per round, which is O(1) space for a fixed round count.",
        uses: [
            "The block cipher IDEA, which uses a Lai-Massey multiplication-addition structure",
            "The FOX family of ciphers, designed with a Lai-Massey round",
            "Teaching the difference between Feistel and Lai-Massey design",
        ],
        references: [
            "Massey, On the Design and Analysis of Block Ciphers, 1991",
            "Junod and Vaudenay, FOX: A New Family of Block Ciphers, SAC 2004",
        ],
        workedExample:
            "Start with L=18 and R=52, so the difference is (18-52) mod 256 = 222. With key 7 the round function returns 245. The new halves are (18+245) mod 256 = 7 and (52+245) mod 256 = 41, whose difference is again 222. Decrypting recomputes F(222, 7) = 245 and subtracts it to return to 18 and 52.",
    },
    id: "lai-massey-scheme",
    name: "Lai-Massey Round Structure",
    category: "cryptography-security",
    complexity: { time: "O(r)", space: "O(1)" },
    defaultInput: { block: 0x1234, key: 0xabcd },
    visualType: "array",
    run,
    pseudocode: [
        "split the 16-bit block into 8-bit halves L and R",
        "for each round r with subkey k_r",
        "compute the difference d = (L - R) mod 256",
        "evaluate the round function T = F(d, k_r)",
        "add T into both halves: L = (L + T) mod 256, R = (R + T) mod 256",
        "observe that the difference L - R is unchanged by the round",
        "decrypt by replaying the rounds with the subkeys in reverse order",
        "done: report the ciphertext and the recovered plaintext",
    ],
};

export default module;
