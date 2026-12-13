/**
 * aont-package-transform.ts - All-or-Nothing Transform (Rivest Package Transform)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An all-or-nothing transform (AONT) makes the whole output necessary to
 * recover any part of the input, so an attacker who misses even one block
 * learns nothing. This package transform picks a key K', encrypts each block
 * as c_i = m_i xor E(K', i), hashes every ciphertext block as h_i = H(i, c_i),
 * and appends the tail L = K' xor h_1 xor ... xor h_s. To invert, recompute the
 * h_i from the received c_i, recover K' from the tail, and decrypt every block.
 * A missing or changed block changes K' and garbles every recovered block.
 *
 * The toy stream is an LCG over 32 bits, truncated to 16 bits, and H is
 * 32-bit FNV-1a over the index bytes followed by the block bytes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(s) for a message of s blocks
 *   Space: O(s) for the transformed blocks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the message blocks and row 1 the ciphertext blocks.
 *   - Row 2 holds the per-block hashes and the tail.
 *   - Row 3 replays the decode and turns red when the recovered key differs.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_KEY = 0x9e3779b9;

/** 16-bit key-stream word for block i under the transform key. */
function streamWord(key: number, index: number): number {
    const state = (Math.imul(key ^ (index + 1), 1664525) + 1013904223) >>> 0;
    return state & 0xffff;
}

/** 32-bit FNV-1a over the index bytes followed by the block bytes. */
function blockHash(index: number, block: number): number {
    const bytes = [index & 0xff, (index >>> 8) & 0xff, block & 0xff, (block >>> 8) & 0xff];
    let hash = 0x811c9dc5;
    for (const byte of bytes) {
        hash ^= byte;
        hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash >>> 0;
}

function charLabel(code: number): string {
    return code >= 32 && code < 127 ? String.fromCharCode(code) : `#${code.toString(16)}`;
}

function hex(value: number, width: number): string {
    return value.toString(16).padStart(width, "0");
}

interface Snapshot {
    message: number[];
    cipher: number[];
    hashes: number[];
    tail: number;
    recovered: number[] | null;
    recoveredKey: number | null;
    intact: boolean;
    active: number;
}

/** Render the four logical rows of the transform. */
function makeCells(snapshot: Snapshot): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const push = (
        id: string,
        label: string,
        value: number,
        row: number,
        col: number,
        state: EntityState,
        role: string,
    ): void => {
        cells.push({
            id,
            type: "cell",
            label,
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row, col, role },
        });
    };
    snapshot.message.forEach((code, index) => {
        push(`m-${index}`, charLabel(code), code, 0, index, index === snapshot.active ? "active" : "idle", "message");
    });
    snapshot.cipher.forEach((value, index) => {
        push(`c-${index}`, hex(value, 4), value, 1, index, index === snapshot.active ? "comparing" : "sorted", "cipher");
    });
    snapshot.hashes.forEach((value, index) => {
        push(`h-${index}`, hex(value, 8), value, 2, index, index === snapshot.active ? "comparing" : "idle", "hash");
    });
    push("tail", hex(snapshot.tail, 8), snapshot.tail, 2, Math.max(0, snapshot.cipher.length), "pivot", "tail");
    if (snapshot.recovered !== null) {
        snapshot.recovered.forEach((code, index) => {
            push(`r-${index}`, charLabel(code), code, 3, index, snapshot.intact ? "sorted" : "error", "recovered");
        });
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { message?: string; key?: number; corrupt?: number } | null) ?? {};
    const messageText = typeof task.message === "string" ? task.message : "ALL OR NOTHING";
    const key = typeof task.key === "number" && Number.isFinite(task.key) ? task.key >>> 0 : DEFAULT_KEY;
    const corrupt = typeof task.corrupt === "number" && Number.isFinite(task.corrupt)
        ? Math.floor(task.corrupt)
        : -1;

    const message = [...messageText].map((ch) => ch.charCodeAt(0));
    const cipher: number[] = [];
    let hashes: number[] = [];
    let tail = key;

    const meta = (
        snapshot: Snapshot,
        line: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ) => ({
        rows: snapshot.recovered === null ? 3 : 4,
        cols: Math.max(1, message.length + 1),
        blocks: message.length,
        key,
        cipher: [...snapshot.cipher],
        hashes: [...snapshot.hashes],
        tail: snapshot.tail,
        recoveredKey: snapshot.recoveredKey ?? -1,
        recovered: snapshot.recovered === null ? [] : [...snapshot.recovered],
        recoveredText: snapshot.recovered === null ? "" : snapshot.recovered.map((code) => String.fromCharCode(code)).join(""),
        intact: snapshot.recoveredKey === null ? false : snapshot.recoveredKey === key,
        line,
        ...extra,
    });

    const snap = (
        description: string,
        codeLineNumber: number,
        active: number,
        recovered: number[] | null = null,
        recoveredKey: number | null = null,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const snapshot: Snapshot = {
            message,
            cipher,
            hashes,
            tail,
            recovered,
            recoveredKey,
            intact: recoveredKey === null || recoveredKey === key,
            active,
        };
        return {
            stepNumber: 0,
            entities: makeCells(snapshot),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: meta(snapshot, codeLineNumber, extra),
        };
    };

    let step = 0;
    const emit = (frame: VisualFrame): VisualFrame => {
        frame.stepNumber = step;
        step += 1;
        return frame;
    };

    yield emit(snap(
        `Split "${messageText}" into ${message.length} block(s) and start the package transform.`,
        0,
        -1,
    ));

    for (let index = 0; index < message.length; index += 1) {
        yield emit(snap(`Block ${index}: encrypt it under the transform key.`, 1, index));
        cipher.push((message[index]! ^ streamWord(key, index)) & 0xffff);
        yield emit(snap(
            `c_${index} = ${hex(message[index]!, 4)} xor ${hex(streamWord(key, index), 4)} = ${hex(cipher[index]!, 4)}.`,
            2,
            index,
        ));
        hashes.push(blockHash(index, cipher[index]!));
        tail = (tail ^ hashes[index]!) >>> 0;
        yield emit(snap(
            `h_${index} = H(${index}, c_${index}) = ${hex(hashes[index]!, 8)}; fold it into the tail.`,
            3,
            index,
        ));
    }

    yield emit(snap(
        `The tail is L = K' xor every h_i = ${hex(tail, 8)}.`,
        4,
        -1,
    ));
    yield emit(snap(
        `Output ${cipher.length} ciphertext block(s) followed by the tail.`,
        5,
        -1,
    ));

    const received = cipher.map((value, index) => (index === corrupt ? (value ^ 1) & 0xffff : value));
    const receivedHashes = received.map((value, index) => blockHash(index, value));
    hashes = receivedHashes;
    yield emit(snap(
        corrupt >= 0
            ? `Decode: recompute h_i from the received blocks; block ${corrupt} was changed.`
            : `Decode: recompute every h_i from the received blocks.`,
        6,
        corrupt,
    ));
    let recoveredKey = tail;
    for (const hash of receivedHashes) recoveredKey = (recoveredKey ^ hash) >>> 0;
    yield emit(snap(
        `Recover K' = L xor h_1 xor ... xor h_s = ${hex(recoveredKey, 8)}.`,
        7,
        -1,
    ));
    const recovered = received.map((value, index) => (value ^ streamWord(recoveredKey, index)) & 0xffff);
    yield emit(snap(
        `Decrypt every block with E(K', i); ${recoveredKey === key ? "the key matches" : "the key changed, so every block is garbled"}.`,
        8,
        -1,
        recovered,
        recoveredKey,
    ));
    yield emit(snap(
        recoveredKey === key
            ? `Done: recovered "${recovered.map((code) => String.fromCharCode(code)).join("")}".`
            : `Done: the package was damaged, so no plaintext block can be trusted.`,
        9,
        -1,
        recovered,
        recoveredKey,
    ));
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Lock every block with one key, then append a tail that hides that key behind a hash of every ciphertext block. With the whole package you can peel the tail, rebuild the key, and decrypt everything. If even one block is missing or altered, its hash is wrong, the rebuilt key is wrong, and every decrypted block is wrong.",
        invariants: [
            "Each ciphertext block is the message block xored with a key-stream word indexed by K'.",
            "The tail equals K' xor the xor of every block hash h_i.",
            "Recomputing the hashes from all received blocks always rebuilds K' exactly.",
        ],
        correctness:
            "Encoding writes c_i = m_i xor E(K', i) and L = K' xor H(0, c_0) xor ... xor H(s-1, c_{s-1}). Decoding computes the same hashes from the received blocks, so L xor them returns K', and xoring each c_i with E(K', i) returns m_i because xor is its own inverse. If any c_j is missing or changed, the recovered key differs from K' and every stream word changes, so no recovered block equals its plaintext with useful probability.",
        complexityRationale:
            "Each of the s blocks is encrypted and hashed once, and the tail folds s hashes, so time is O(s). The output stores s ciphertext blocks, s hashes, and one tail, which is O(s) space.",
        uses: [
            "Protecting bulk encryption against partial ciphertext leakage",
            "Content distribution where a missing block should reveal nothing",
            "Building committing encryption from a plain block cipher",
        ],
        references: [
            "Rivest, All-or-Nothing Encryption and the Package Transform, FSE 1997",
            "Fowler, Noll, Vo and Eastlake, FNV Hash, IETF draft, 1991",
        ],
        workedExample:
            "For \"CAT\" with key 1 the three ciphertext blocks are e_C, e_A, e_T and the tail is 1 xor h_0 xor h_1 xor h_2. With the full package the decoder recreates the three h values, recovers key 1, and decrypts C, A, T. If the block for A is replaced, h_1 changes, the recovered key is wrong, and C, A, and T all decrypt to garbage.",
    },
    id: "aont-package-transform",
    name: "All-or-Nothing Transform",
    category: "cryptography-security",
    complexity: { time: "O(s)", space: "O(s)" },
    defaultInput: { message: "ALL OR NOTHING", key: 0x12345678, corrupt: -1 },
    visualType: "grid",
    run,
    pseudocode: [
        "split the message into blocks and pick a transform key K'",
        "for each message block i",
        "encrypt it with the key stream: c_i = m_i xor E(K', i)",
        "hash the ciphertext block with its index: h_i = H(i, c_i)",
        "form the tail L = K' xor h_1 xor ... xor h_s",
        "output the ciphertext blocks followed by L",
        "to invert, recompute every h_i from the received c_i",
        "recover K' = L xor h_1 xor ... xor h_s",
        "decrypt every block with E(K', i)",
        "done: one missing or changed block changes K' and garbles every output",
    ],
};

export default module;
