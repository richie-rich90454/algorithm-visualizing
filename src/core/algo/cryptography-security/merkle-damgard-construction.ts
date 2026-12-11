/**
 * merkle-damgard-construction.ts - Merkle-Damgard Hash Construction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Merkle-Damgard builds a hash from a fixed-size compression function. The
 * message is padded with a one bit, zeros, and its bit length so that the
 * total is a whole number of blocks. Each block is folded into a running
 * state: state = compress(state, block). The final state is the digest.
 * This structure underlies MD5, SHA-1, and the SHA-2 family.
 *
 * This module uses a small instructional instance: a 32-bit state, 16-byte
 * blocks, and an FNV-inspired compression function. It is a model of the
 * construction, not a cryptographic hash.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for a message of n bytes
 *   Space: O(n) for the padded message and the display
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0: the four bytes of the running state.
 *   - Row 1: the padded message bytes.
 *   - The block being compressed and the current word are highlighted.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const BLOCK_BYTES = 16;
const WORD_BYTES = 4;
const LENGTH_BYTES = 8;
const INITIAL_STATE = 0x811c9dc5;
const PRIME = 16777619;

interface MdInput {
    message?: string;
}

/** Turn a string into bytes, keeping the low eight bits of each code unit. */
function toBytes(text: string): number[] {
    return [...text].map((ch) => ch.charCodeAt(0) & 0xff);
}

/** Append the one bit, zero fill, and the eight-byte big-endian bit length. */
function pad(bytes: number[]): number[] {
    const padded = [...bytes, 0x80];
    while (padded.length % BLOCK_BYTES !== BLOCK_BYTES - LENGTH_BYTES) {
        padded.push(0);
    }
    const bitLength = bytes.length * 8;
    for (let i = 0; i < LENGTH_BYTES; i += 1) {
        const shift = (LENGTH_BYTES - 1 - i) * 8;
        padded.push(shift >= 32 ? 0 : (bitLength >>> shift) & 0xff);
    }
    return padded;
}

/** Fold one 16-byte block into the 32-bit state. */
function compress(state: number, block: number[]): number {
    let h = state >>> 0;
    for (let word = 0; word < block.length / WORD_BYTES; word += 1) {
        const base = word * WORD_BYTES;
        const value =
            (((block[base] ?? 0) << 24) |
                ((block[base + 1] ?? 0) << 16) |
                ((block[base + 2] ?? 0) << 8) |
                (block[base + 3] ?? 0)) >>>
            0;
        h = (h ^ value) >>> 0;
        h = Math.imul(h, PRIME) >>> 0;
        h = ((h << 13) | (h >>> 19)) >>> 0;
    }
    return h >>> 0;
}

/** Split a 32-bit state into four big-endian bytes. */
function stateBytes(h: number): number[] {
    return [(h >>> 24) & 0xff, (h >>> 16) & 0xff, (h >>> 8) & 0xff, h & 0xff];
}

/** Render the state row and the padded message row. */
function makeCells(
    state: number,
    padded: number[],
    activeWord: number,
    stateState: EntityState,
): VisualEntity[] {
    const cells: VisualEntity[] = stateBytes(state).map((byte, index) => ({
        id: `state-${index}`,
        type: "cell" as const,
        label: byte.toString(16).padStart(2, "0"),
        value: byte,
        state: stateState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index, byte },
    }));
    padded.forEach((byte, index) => {
        const word = Math.floor(index / WORD_BYTES);
        cells.push({
            id: `msg-${index}`,
            type: "cell" as const,
            label: byte.toString(16).padStart(2, "0"),
            value: byte,
            state: activeWord >= 0 && word === activeWord ? "comparing" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: index, byte, word },
        });
    });
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as MdInput | null) ?? {};
    const message = typeof task.message === "string" ? task.message : "MERKLE";
    const bytes = toBytes(message);
    let state = INITIAL_STATE;
    let padded: number[] = [];
    let step = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        activeWord = -1,
        stateState: EntityState = "idle",
        meta: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(state, padded, activeWord, stateState),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { state: stateBytes(state), padded: [...padded], block: -1, word: -1, digest: state.toString(16).padStart(8, "0"), ...meta },
    });

    yield emit(`Start from the fixed initial state 0x${INITIAL_STATE.toString(16)} with a ${bytes.length}-byte message.`, 0);

    padded = [...bytes, 0x80];
    yield emit("Append one bit set to one, shown as the byte 0x80.", 1);

    while (padded.length % BLOCK_BYTES !== BLOCK_BYTES - LENGTH_BYTES) {
        padded.push(0);
    }
    yield emit("Zero-fill until eight bytes remain in the final block.", 1);

    const bitLength = bytes.length * 8;
    for (let i = 0; i < LENGTH_BYTES; i += 1) {
        const shift = (LENGTH_BYTES - 1 - i) * 8;
        padded.push(shift >= 32 ? 0 : (bitLength >>> shift) & 0xff);
    }
    yield emit(`Append the ${bitLength}-bit message length as an eight-byte integer.`, 2);

    const blocks: number[][] = [];
    for (let start = 0; start < padded.length; start += BLOCK_BYTES) {
        blocks.push(padded.slice(start, start + BLOCK_BYTES));
    }
    yield emit(`The padded message is ${padded.length} bytes, or ${blocks.length} block(s).`, 3);

    for (let b = 0; b < blocks.length; b += 1) {
        const block = blocks[b] ?? [];
        yield emit(`Begin block ${b + 1} of ${blocks.length}.`, 4, -1);
        for (let word = 0; word < block.length / WORD_BYTES; word += 1) {
            state = compress(state, block.slice(word * WORD_BYTES, (word + 1) * WORD_BYTES));
            yield emit(`Compress word ${word} of block ${b + 1} into the running state.`, 5, word, "comparing");
            yield emit(`Running state is now 0x${state.toString(16).padStart(8, "0")}.`, 6, word, "active", {
                block: b,
                word,
            });
        }
    }

    yield emit(`Digest complete: 0x${state.toString(16).padStart(8, "0")}.`, 7, -1, "sorted");
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A compression function accepts a fixed-size block and a fixed-size state and outputs a new state. Merkle-Damgard turns that fixed-size tool into a hash for messages of any length by chaining: pad the message to whole blocks, then feed each block and the previous state into the compression function. The chaining is what makes the digest depend on every earlier block.",
        invariants: [
            "The running state has a fixed size regardless of message length.",
            "Every block is processed exactly once, in order.",
            "The padded message length is a multiple of the block size.",
            "Changing any message byte changes the input to some compression call.",
        ],
        correctness:
            "The padding makes the length unambiguous, so distinct messages produce distinct padded byte strings. Processing the blocks in order computes state_i = compress(state_{i-1}, block_i) by induction on i, and the final state is therefore a deterministic function of the whole message. If the compression function is collision resistant the chained construction is collision resistant as well, which is the classic Merkle-Damgard reduction.",
        complexityRationale:
            "Padding touches each byte once and the compression loop touches each block once with constant work per word, so total time is linear in the message length. The padded copy and the displayed cells take linear space.",
        uses: [
            "The structural basis of MD5, SHA-1, and SHA-2",
            "Designing new hash functions from a proven block transform",
            "Teaching length-extension attacks on chained hashes",
            "Building message authentication codes such as HMAC",
        ],
        references: [
            "Merkle, Secrecy, Authentication, and Public Key Systems, 1979",
            "Damgard, A Design Principle for Hash Functions, CRYPTO 1989",
            "NIST, FIPS 180-4, Secure Hash Standard",
            "Katz and Lindell, Introduction to Modern Cryptography, Chapter 5",
        ],
        workedExample:
            "For the message MERKLE (6 bytes) the padding adds 0x80, one zero byte, and the 64-bit length 48, giving one 16-byte block. The compression function folds the four 32-bit words into the initial state, and the resulting 32-bit state is printed as the eight-hex-digit digest.",
    },
    id: "merkle-damgard-construction",
    name: "Merkle-Damgard Construction",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { message: "MERKLE" },
    visualType: "grid",
    run,
    pseudocode: [
        "start with a fixed initial state value",
        "append a one bit and zeros until eight bytes remain in the block",
        "append the message length in bits as an eight-byte integer",
        "split the padded message into sixteen-byte blocks",
        "for each block in order",
        "combine the running state with the block using the compression function",
        "set the running state to the compressed result",
        "done: return the final state as the digest",
    ],
};

export default module;
