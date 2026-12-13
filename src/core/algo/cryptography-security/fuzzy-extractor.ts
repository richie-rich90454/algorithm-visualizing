/**
 * fuzzy-extractor.ts - Fuzzy Extractor From a Hamming Secure Sketch
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A fuzzy extractor turns a noisy secret, such as a fingerprint template, into
 * a stable key. Generation encodes a random message with an error-correcting
 * code, publishes the exclusive-or of the input and the codeword as helper
 * data, and hashes the codeword into a key. Reproduction takes a slightly
 * different input, exclusive-ors it with the same helper data, corrects the
 * result back to the nearest codeword, and hashes that codeword. If the two
 * inputs differ in at most the number of correctable errors, both hashes are
 * equal. This demo uses the seven-bit Hamming code, which corrects one error.
 *
 * The hash here is a deterministic toy fold, so the structure is faithful but
 * the demo provides no real cryptographic security.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for an n-bit input
 *   Space: O(n) for the helper data and the working bits
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row zero holds the original input bits and row one the chosen codeword.
 *   - Row two is the helper data published during generation.
 *   - Rows three through five replay reproduction: the noisy input, its
 *     exclusive-or with the helper data, and the corrected codeword.
 *   - Row six shows the syndrome; a nonzero syndrome points at the bit to flip.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ExtractorInput {
    bits?: number[];
    message?: number[];
    errors?: number[];
}

const LENGTH = 7;

/** Encode four data bits into the seven-bit Hamming code. */
function encode(message: number[]): number[] {
    const d0 = message[0] ?? 0;
    const d1 = message[1] ?? 0;
    const d2 = message[2] ?? 0;
    const d3 = message[3] ?? 0;
    const p1 = d0 ^ d1 ^ d3;
    const p2 = d0 ^ d2 ^ d3;
    const p4 = d1 ^ d2 ^ d3;
    return [p1, p2, d0, p4, d1, d2, d3];
}

/** Compute the syndrome of a seven-bit word and the corrected codeword. */
function decode(bits: number[]): { syndrome: number; corrected: number[] } {
    const at = (position: number) => bits[position - 1] ?? 0;
    const s1 = at(1) ^ at(3) ^ at(5) ^ at(7);
    const s2 = at(2) ^ at(3) ^ at(6) ^ at(7);
    const s4 = at(4) ^ at(5) ^ at(6) ^ at(7);
    const syndrome = s1 + 2 * s2 + 4 * s4;
    const corrected = bits.slice();
    if (syndrome >= 1 && syndrome <= 7) {
        corrected[syndrome - 1] = (corrected[syndrome - 1] ?? 0) ^ 1;
    }
    return { syndrome, corrected };
}

/** Deterministic toy key derivation over the codeword bits. */
function hashBits(bits: number[]): number {
    let hash = 2166136261;
    for (const bit of bits) {
        hash ^= (bit & 1) + 1;
        hash = Math.imul(hash, 16777619) >>> 0;
    }
    return hash >>> 0;
}

function makeCells(rows: number[][], activeRow: number, syndrome: number, done: boolean, failed = false): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const labels = ["input", "codeword", "helper", "noisy", "xor", "corrected"];
    for (let row = 0; row < rows.length; row += 1) {
        const values = rows[row] ?? [];
        for (let col = 0; col < values.length; col += 1) {
            let state: EntityState = "idle";
            if (done) {
                state = row === rows.length - 1 && failed ? "error" : "sorted";
            } else if (row === activeRow) {
                state = "comparing";
            } else if (row < activeRow) {
                state = "sorted";
            }
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: `${labels[row] ?? "row"}${col}=${values[col]}`,
                value: values[col] ?? 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, group: labels[row] ?? "row" },
            });
        }
    }
    const syndromeBits = [syndrome & 1, (syndrome >> 1) & 1, (syndrome >> 2) & 1];
    syndromeBits.forEach((bit, col) => {
        entities.push({
            id: `cell-syndrome-${col}`,
            type: "cell",
            label: `s${2 ** col}=${bit}`,
            value: bit,
            state: syndrome === 0 ? "sorted" : bit === 1 ? "error" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 6, col, group: "syndrome" },
        });
    });
    return entities;
}

/** The fuzzy extractor generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ExtractorInput | null) ?? {};
    const rawBits = Array.isArray(task.bits) && task.bits.length > 0 ? task.bits : [1, 0, 1, 1, 0, 0, 1];
    const w = Array.from({ length: LENGTH }, (_, i) => ((rawBits[i] ?? 0) & 1));
    const rawMessage = Array.isArray(task.message) && task.message.length > 0 ? task.message : [1, 0, 1, 0];
    const message = Array.from({ length: 4 }, (_, i) => ((rawMessage[i] ?? 0) & 1));
    const errors = Array.isArray(task.errors)
        ? [...new Set(task.errors.map((value) => Math.floor(Number(value))).filter((value) => value >= 0 && value < LENGTH))]
        : [2];

    const codeword = encode(message);
    const helper = w.map((bit, i) => bit ^ (codeword[i] ?? 0));
    const key = hashBits(codeword);
    const noisy = w.map((bit, i) => (errors.includes(i) ? bit ^ 1 : bit));
    const x = noisy.map((bit, i) => bit ^ (helper[i] ?? 0));
    const { syndrome, corrected } = decode(x);
    const keyPrime = hashBits(corrected);
    const match = key === keyPrime;

    let step = 0;
    const emit = (
        rows: number[][],
        activeRow: number,
        description: string,
        codeLine: number,
        done = false,
    ) => ({
        stepNumber: step++,
        entities: makeCells(rows, activeRow, syndrome, done, done && !match),
        edges: [],
        description,
        codeLineNumber: codeLine,
        layout: "grid" as const,
        meta: {
            rows: 7,
            cols: LENGTH,
            helper: [...helper],
            key,
            keyPrime: done ? keyPrime : -1,
            syndrome: done ? syndrome : -1,
            match: done ? match : false,
            errors: [...errors],
        },
    });

    yield emit(
        [w, codeword],
        0,
        `Input bits ${w.join("")} and message ${message.join("")} selected for generation.`,
        0,
    );
    yield emit(
        [w, codeword],
        1,
        `The message encodes to the Hamming codeword ${codeword.join("")}.`,
        1,
    );
    yield emit(
        [w, codeword, helper],
        2,
        `Helper data ${helper.join("")} is the input exclusive-or the codeword.`,
        2,
    );
    yield emit(
        [w, codeword, helper],
        2,
        `The extracted key is the toy hash of the codeword, ${key}.`,
        3,
    );
    yield emit(
        [w, codeword, helper, noisy],
        3,
        `Reproduction reads the noisy input ${noisy.join("")} with errors at [${errors.join(", ")}].`,
        4,
    );
    yield emit(
        [w, codeword, helper, noisy, x],
        4,
        `Exclusive-or with the helper data gives ${x.join("")}, the codeword plus the error pattern.`,
        5,
    );
    yield emit(
        [w, codeword, helper, noisy, x, corrected],
        5,
        `Syndrome ${syndrome} ${syndrome === 0 ? "shows no error" : `points at bit ${syndrome}`}; correction gives ${corrected.join("")}.`,
        6,
    );
    yield emit(
        [w, codeword, helper, noisy, x, corrected],
        5,
        `The recovered key is the toy hash of the corrected codeword, ${keyPrime}.`,
        7,
    );
    yield emit(
        [w, codeword, helper, noisy, x, corrected],
        5,
        match
            ? `Keys ${key} and ${keyPrime} match: the noisy input reproduced the key.`
            : `Keys ${key} and ${keyPrime} differ: the noise exceeded the one-bit correction limit.`,
        8,
        true,
    );
}

/** The fuzzy extractor module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A fingerprint read twice is never bit-identical, so hashing it directly would give two unrelated keys. Instead, generation hides the input behind a random codeword: the helper data is the difference between the input and that codeword. During reproduction the helper data is subtracted again, leaving the codeword plus whatever noise separates the two readings. Error correction removes that noise, and the hash of the recovered codeword is the same key as before.",
        invariants: [
            "The helper data is the bitwise exclusive-or of the input and a valid codeword.",
            "Subtracting the helper data leaves the codeword plus the difference between the two inputs.",
            "A syndrome of zero means the word is already a codeword; otherwise it names the single bit to flip.",
        ],
        correctness:
            "Let w be the enrolled input, c the codeword, and P = w xor c the helper data. A noisy reading w' differs from w in an error vector e, so w' xor P = c xor e. The Hamming code has minimum distance three, so when e has weight at most one the nearest codeword to c xor e is exactly c, and the syndrome decoder returns it. Hashing the same codeword yields the same key. With two or more errors the decoder may land on a different codeword, which is why the key is not guaranteed and the demo reports the mismatch.",
        complexityRationale:
            "Encoding, the exclusive-ors, the syndrome, and the hash each touch the seven bits a constant number of times, so time and space are linear in the input length. The visualized frames hold six rows of seven cells plus three syndrome cells.",
        uses: [
            "Deriving stable keys from biometric measurements",
            "Protecting passwords and device secrets with error-tolerant recovery",
            "A teaching model for secure sketches and privacy-preserving key generation",
        ],
        references: [
            "Dodis, Reyzin, and Smith, Fuzzy Extractors: How to Generate Strong Keys from Biometrics and Other Noisy Data, 2004",
            "Hamming, Error Detecting and Error Correcting Codes, 1950",
            "Juels and Wattenberg, A Fuzzy Commitment Scheme, 1999",
        ],
        workedExample:
            "Enroll the input 1011001 with codeword 1011010: the helper data is 0000011. Reproduce from 1001001, which differs in one bit. Exclusive-or with the helper gives 1001010, whose syndrome is 3, pointing at position three. Flipping that bit restores 1011010, so the hash and therefore the key match. A second flipped bit would generally break the match.",
    },
    id: "fuzzy-extractor",
    name: "Fuzzy Extractor",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { bits: [1, 0, 1, 1, 0, 0, 1], message: [1, 0, 1, 0], errors: [2] },
    visualType: "grid",
    run,
    pseudocode: [
        "normalize the seven-bit input and choose a four-bit message",
        "encode the message into a Hamming codeword",
        "the helper data is the input exclusive-or the codeword",
        "the extracted key is a hash of the codeword",
        "read the noisy seven-bit input",
        "exclusive-or it with the helper data to get a noisy codeword",
        "compute the syndrome and flip the indicated bit",
        "hash the corrected codeword to recover the key",
        "done: report whether the two keys match",
    ],
};

export default module;
