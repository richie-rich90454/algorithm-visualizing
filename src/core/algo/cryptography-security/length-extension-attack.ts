/**
 * length-extension-attack.ts - Merkle-Damgard Length Extension
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A Merkle-Damgard hash processes the message in fixed blocks and carries a
 * chaining state forward. If a MAC is computed as H(secret || message), an
 * attacker who sees the MAC and knows the secret length already knows the
 * internal state after the padded prefix. Appending more blocks from that state
 * produces a valid MAC for message || padding || suffix without ever learning
 * the secret. This module uses a toy 32-bit compression function so the forgery
 * can be traced block by block.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n bytes hashed in the original and forged messages
 *   Space: O(n) for the block buffers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 cells are the blocks of secret || message || padding.
 *   - Row 1 cells are the appended suffix and its continuation padding.
 *   - meta carries the known MAC, the forged MAC, and the legitimate MAC of
 *     the extended message, which are equal.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

const BLOCK = 4;
const IV = 0x811c9dc5;

interface ExtensionInput {
    secret?: number[];
    message?: number[];
    suffix?: number[];
}

/** FNV-style compression mixed with a rotation, one byte at a time. */
function compressByte(state: number, byte: number): number {
    let value = (state ^ (byte & 0xff)) >>> 0;
    value = Math.imul(value, 0x01000193) >>> 0;
    return ((value << 5) | (value >>> 27)) >>> 0;
}

function compressBlock(state: number, block: number[]): number {
    let value = state >>> 0;
    for (let i = 0; i < BLOCK; i += 1) {
        value = compressByte(value, block[i] ?? 0);
    }
    return value;
}

/** Hash complete blocks only; the caller supplies already-padded bytes. */
function hashBlocks(bytes: number[], state: number): number {
    let value = state >>> 0;
    for (let offset = 0; offset + BLOCK <= bytes.length; offset += BLOCK) {
        value = compressBlock(value, bytes.slice(offset, offset + BLOCK));
    }
    return value;
}

/** Merkle-Damgard padding with a 4-byte big-endian bit length. */
function pad(message: number[], lengthOverride?: number): number[] {
    const out = message.slice();
    out.push(0x80);
    while (out.length % BLOCK !== 0) {
        out.push(0);
    }
    const total = lengthOverride ?? message.length;
    const bits = total * 8;
    out.push((bits >>> 24) & 0xff, (bits >>> 16) & 0xff, (bits >>> 8) & 0xff, bits & 0xff);
    return out;
}

function mdHash(message: number[]): number {
    return hashBlocks(pad(message), IV);
}

function hex(value: number): string {
    return (value >>> 0).toString(16).toUpperCase().padStart(8, "0");
}

function blocksOf(bytes: number[]): number[][] {
    const blocks: number[][] = [];
    for (let offset = 0; offset < bytes.length; offset += BLOCK) {
        blocks.push(bytes.slice(offset, offset + BLOCK));
    }
    return blocks;
}

function makeCells(
    prefixBlocks: number[][],
    continuationBlocks: number[][],
    prefixStates: number[],
    continuationStates: number[],
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    prefixBlocks.forEach((block, index) => {
        entities.push({
            id: `prefix-${index}`,
            type: "cell",
            label: `${hex(prefixStates[index] ?? IV)}`,
            value: prefixStates[index] ?? IV,
            state: index === prefixBlocks.length - 1 ? "active" : "sorted",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, block: block.map((b) => hex(b)).join("") },
        });
    });
    continuationBlocks.forEach((block, index) => {
        entities.push({
            id: `suffix-${index}`,
            type: "cell",
            label: `${hex(continuationStates[index] ?? 0)}`,
            value: continuationStates[index] ?? 0,
            state: index === continuationBlocks.length - 1 ? "active" : "visited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: index, block: block.map((b) => hex(b)).join("") },
        });
    });
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ExtensionInput | null) ?? {};
    const secret =
        Array.isArray(task.secret) && task.secret.length > 0
            ? task.secret.map((b) => b & 0xff)
            : [0x6b, 0x65, 0x79];
    const message = Array.isArray(task.message)
        ? task.message.map((b) => b & 0xff)
        : [0x68, 0x65, 0x6c, 0x6c, 0x6f];
    const suffix = Array.isArray(task.suffix) ? task.suffix.map((b) => b & 0xff) : [0x21, 0x21];

    const prefix = pad(secret.concat(message));
    const prefixBlocks = blocksOf(prefix);
    const prefixStates: number[] = [];
    let state = IV;
    for (const block of prefixBlocks) {
        state = compressBlock(state, block);
        prefixStates.push(state);
    }
    const knownMac = state;

    const totalBytes = prefix.length + suffix.length;
    const continuation = pad(suffix, totalBytes);
    const continuationBlocks = blocksOf(continuation);
    const continuationStates: number[] = [];
    let forgedState = knownMac;
    for (const block of continuationBlocks) {
        forgedState = compressBlock(forgedState, block);
        continuationStates.push(forgedState);
    }
    const forgedMac = forgedState;

    const extended = secret.concat(message, prefix.slice(secret.length + message.length), suffix);
    const legitimateMac = mdHash(extended);
    const cols = Math.max(prefixBlocks.length, continuationBlocks.length);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(prefixBlocks, [], prefixStates, []),
        edges: [],
        description: `A MAC is H(secret || message); the padded prefix is ${prefixBlocks.length} block(s) ending in state ${hex(knownMac)}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: {
            rows: 2,
            cols,
            knownMac,
            forgedMac: 0,
            legitimateMac: 0,
            secretLength: secret.length,
            blocksAbsorbed: prefixBlocks.length,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(prefixBlocks, [], prefixStates, []),
        edges: [],
        description: `The known MAC ${hex(knownMac)} is the chaining state after the padded prefix.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: {
            rows: 2,
            cols,
            knownMac,
            forgedMac: 0,
            legitimateMac: 0,
            secretLength: secret.length,
            blocksAbsorbed: prefixBlocks.length,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(prefixBlocks, continuationBlocks, prefixStates, []),
        edges: [],
        description: `Choose the suffix ${suffix.map((b) => b.toString(16)).join(" ")} and compute its continuation padding of ${continuationBlocks.length} block(s).`,
        codeLineNumber: 2,
        layout: "grid",
        meta: {
            rows: 2,
            cols,
            knownMac,
            forgedMac: 0,
            legitimateMac: 0,
            secretLength: secret.length,
            blocksAbsorbed: prefixBlocks.length,
        },
    };
    step += 1;

    for (let i = 0; i < continuationBlocks.length; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(
                prefixBlocks,
                continuationBlocks.slice(0, i + 1),
                prefixStates,
                continuationStates.slice(0, i + 1),
            ),
            edges: [],
            description: `Attacker absorbs suffix block ${i} from the known state, reaching ${hex(continuationStates[i] ?? 0)}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: {
                rows: 2,
                cols,
                knownMac,
                forgedMac: continuationStates[i] ?? 0,
                legitimateMac: 0,
                secretLength: secret.length,
                blocksAbsorbed: prefixBlocks.length + i + 1,
            },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(prefixBlocks, continuationBlocks, prefixStates, continuationStates),
        edges: [],
        description: `The result ${hex(forgedMac)} is a valid MAC for the longer message.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: {
            rows: 2,
            cols,
            knownMac,
            forgedMac,
            legitimateMac: 0,
            secretLength: secret.length,
            blocksAbsorbed: prefixBlocks.length + continuationBlocks.length,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(prefixBlocks, continuationBlocks, prefixStates, continuationStates),
        edges: [],
        description: `Verify it equals the legitimate MAC of secret || message || pad || suffix: ${hex(legitimateMac)}; match ${forgedMac === legitimateMac}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: {
            rows: 2,
            cols,
            knownMac,
            forgedMac,
            legitimateMac,
            secretLength: secret.length,
            blocksAbsorbed: prefixBlocks.length + continuationBlocks.length,
            forged: forgedMac === legitimateMac,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(prefixBlocks, continuationBlocks, prefixStates, continuationStates),
        edges: [],
        description: `Done: forged MAC ${hex(forgedMac)} and legitimate MAC ${hex(legitimateMac)}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: {
            rows: 2,
            cols,
            knownMac,
            forgedMac,
            legitimateMac,
            secretLength: secret.length,
            blocksAbsorbed: prefixBlocks.length + continuationBlocks.length,
            forged: forgedMac === legitimateMac,
        },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A Merkle-Damgard hash is a chain: each block updates a state that is passed to the next, and the final state is the digest. Padding is appended only at the very end. If you are handed the digest of secret || message, you are effectively handed the chain state after the padded prefix, so you can keep chaining new blocks yourself. The result is a digest of a longer message that starts with the secret, even though you never saw it.",
        invariants: [
            "The chaining state after a prefix depends only on that prefix, not on what follows.",
            "Padding is a deterministic function of the total message length.",
            "Appending blocks to a known state yields the same state as hashing the whole concatenation.",
        ],
        correctness:
            "Let P be the padded prefix secret || message. The known MAC is the state after processing P. The attacker computes the continuation padding for the suffix using the total length, then chains the suffix blocks from that state. The legitimate hash of secret || message || pad || suffix processes exactly P followed by the same continuation blocks, because P is block aligned and the length field matches. By induction over blocks the two states agree, so the forged MAC equals the legitimate one.",
        complexityRationale:
            "Both the original and the forged message are hashed block by block, each block touching a constant number of bytes, so time is linear in the total byte count. Buffering the padded messages takes linear space.",
        uses: [
            "Breaking naive MAC constructions such as H(secret || message)",
            "Motivating HMAC and other envelope-based constructions",
            "Teaching why hash functions need domain separation from MACs",
        ],
        references: [
            "Merkle, One Way Hash Functions and DES, CRYPTO 1989",
            "Bellare, Canetti, Krawczyk, Keying Hash Functions for Message Authentication, CRYPTO 1996",
        ],
        workedExample:
            "With a three-byte secret and the message hello, the padded prefix ends on a block boundary with some state S = MAC. Appending the two-byte suffix !! plus its continuation padding and chaining from S produces the same digest as hashing secret || hello || pad || !! directly, which the final frame confirms.",
    },
    id: "length-extension-attack",
    name: "Length Extension Attack",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        secret: [0x6b, 0x65, 0x79],
        message: [0x68, 0x65, 0x6c, 0x6c, 0x6f],
        suffix: [0x21, 0x21],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "compute the padded prefix secret || message",
        "the known MAC is the chaining state after that prefix",
        "choose a suffix and compute its continuation padding",
        "chain the suffix blocks starting from the known MAC",
        "the result is a valid MAC for the longer message",
        "verify it equals the legitimate MAC of secret || message || pad || suffix",
        "done: report the forged and legitimate MACs",
    ],
};

export default module;
