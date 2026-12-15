/**
 * pearson-hashing.ts - Pearson Hashing.
 *
 * Pearson's hash is a tiny byte-wise mixing function: h = T[h xor c], where T
 * is a permutation of the 256 byte values. One lookup per input byte makes it
 * extremely fast on small inputs, and the permutation hides the structure
 * that a plain xor would expose.
 *
 *   Time:  O(n) for n input bytes
 *   Space: O(1) beyond the 256-byte table
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

function makeTable(): Uint8Array {
    const table = new Uint8Array(256);
    for (let i = 0; i < 256; i += 1) table[i] = i;
    let seed = 0x1234567;
    const next = (): number => {
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        return seed >>> 0;
    };
    for (let i = 255; i > 0; i -= 1) {
        const j = next() % (i + 1);
        const tmp = table[i] as number;
        table[i] = table[j] as number;
        table[j] = tmp;
    }
    return table;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" && task.text.length > 0 ? task.text : "pearson";
    const codes = text.split("").map((char) => char.charCodeAt(0) & 0xff);
    const table = makeTable();

    let h = 0;
    let current = -1;
    let step = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = makeCharacters(text).map((char) => {
            const index = Number(char.metadata["index"]);
            const state: EntityState = index === current ? "comparing" : index < current ? "sorted" : "idle";
            return { ...char, state };
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta: { hash: h, text, ...meta },
        };
    };

    yield frame("Build a fixed permutation T of the 256 byte values.", 0);
    step += 1;

    yield frame("Start with the hash h = 0.", 1);
    step += 1;

    yield frame("Visit each byte c of the input from left to right.", 2, { length: codes.length });
    step += 1;

    for (let index = 0; index < codes.length; index += 1) {
        current = index;
        const code = codes[index] as number;
        const before = h;
        const indexXor = (before ^ code) & 0xff;
        h = table[indexXor] as number;
        yield frame(
            `h = T[${before} xor ${code}] = T[${indexXor}] = ${h}.`,
            3,
            { charIndex: index, code, before, indexXor, after: h },
        );
        step += 1;
    }

    current = codes.length;
    yield frame(`Done: the 8-bit Pearson fingerprint of "${text}" is ${h}.`, 4, { fingerprint: h });
}

const module: AlgorithmModule = {
    id: "pearson-hashing",
    name: "Pearson Hashing",
    category: "string",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { text: "pearson" },
    visualType: "text",
    run,
    pseudocode: [
        "build a fixed permutation T of the 256 byte values",
        "start with the hash h = 0",
        "for each byte c of the input:",
        "replace h with T[h xor c]",
        "done: h is the 8-bit Pearson fingerprint",
    ],
    education: {
        intuition:
            "A Pearson hash walks the input one byte at a time and uses the current hash xor the next byte as an index into a random-looking permutation. Each step destroys the simple xor structure, so small input changes spread into unrelated output bytes.",
        invariants: [
            "h is always one byte, because T maps every index into 0..255.",
            "After k bytes, h depends on all k bytes processed so far.",
            "The table stays a permutation throughout, so no output byte is unreachable.",
        ],
        correctness:
            "The recurrence h_k = T[h_{k-1} xor c_k] with h_0 = 0 defines the fingerprint exactly. The loop applies it once per byte in order, so the final h is the Pearson hash of the whole input. Because T is a permutation, the map from the previous hash to the next one is a bijection for each fixed byte.",
        complexityRationale:
            "Each byte costs one xor and one table lookup, giving linear time in the input length. The table is a fixed 256 bytes and the hash is a single byte, so extra space is constant.",
        uses: [
            "Fast hash tables and checksums on small keys",
            "Teaching substitution-permutation mixing",
            "Building randomized hash families by choosing T",
        ],
        references: [
            "Pearson, Fast hashing of variable-length text strings, Communications of the ACM, 1990",
            "Knuth, The Art of Computer Programming, Vol. 3, sorting and searching",
        ],
        workedExample:
            "With h = 0 and the first byte 'p' = 112, the index is 112 and h becomes T[112]. The next byte 'e' = 101 then indexes T[T[112] xor 101], and so on to the end of the word.",
    },
};

export default module;
