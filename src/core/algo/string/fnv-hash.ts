/**
 * fnv-hash.ts - Fowler-Noll-Vo (FNV-1a) hash.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * FNV-1a folds a byte string into a fixed 32-bit fingerprint. It starts from a
 * constant offset basis, then for every byte it first XORs the byte into the
 * accumulator and then multiplies by a fixed prime, all modulo 2^32. The XOR
 * before the multiply is what distinguishes FNV-1a from the original FNV-1.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one XOR and one multiply per byte
 *   Space: O(1) - a single 32-bit accumulator
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - UTF-8 bytes are shown in hex before the accumulator.
 *   - The current byte is YELLOW (comparing); finished bytes are GREEN.
 *   - The running 32-bit accumulator is shown in hex on the right.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** The 32-bit FNV offset basis. */
export const FNV_OFFSET_BASIS = 0x811c9dc5;
/** The 32-bit FNV prime. */
export const FNV_PRIME = 0x01000193;

/** Hash a byte sequence with FNV-1a. */
export function fnv1a(bytes: number[]): number {
    let hash = FNV_OFFSET_BASIS;
    for (const byte of bytes) {
        hash ^= byte & 0xff;
        hash = Math.imul(hash, FNV_PRIME);
    }
    return hash >>> 0;
}

/** Render a 32-bit value as eight lowercase hex digits. */
export function fnvHex(value: number): string {
    return (value >>> 0).toString(16).padStart(8, "0");
}

function textEntities(parts: Array<{ text: string; state: EntityState }>): VisualEntity[] {
    const out: VisualEntity[] = [];
    let index = 0;
    for (const part of parts) {
        for (const ch of part.text) {
            out.push({
                id: `char-${index}`,
                type: "character",
                label: ch,
                value: ch,
                state: part.state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index },
            });
            index += 1;
        }
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "Hello, world!";
    const bytes = [...new TextEncoder().encode(text)].slice(0, 24);
    const byteHex = bytes.map((b) => b.toString(16).padStart(2, "0")).join(" ");
    let hash = FNV_OFFSET_BASIS;
    let step = 0;

    const frame = (description: string, line: number, activeByte = -1): VisualFrame => ({
        stepNumber: step++,
        entities: textEntities([
            { text: `bytes ${byteHex || "(none)"}   `, state: "idle" },
            { text: `hash ${fnvHex(hash)}`, state: "highlight" },
            { text: activeByte >= 0 ? `  byte ${activeByte}` : "", state: "comparing" },
        ]),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: { bytes: bytes.length, hash: hash >>> 0, hashHex: fnvHex(hash), activeByte },
    });

    yield frame(
        `Start from the 32-bit offset basis ${fnvHex(FNV_OFFSET_BASIS)} and hash ${bytes.length} UTF-8 byte(s).`,
        0,
    );
    for (let i = 0; i < bytes.length; i += 1) {
        const byte = bytes[i] as number;
        yield frame(`Take byte ${i} of "${text}": 0x${byte.toString(16).padStart(2, "0")}.`, 1, i);
        hash ^= byte;
        yield frame(`XOR 0x${byte.toString(16).padStart(2, "0")} into the accumulator: ${fnvHex(hash)}.`, 2, i);
        hash = Math.imul(hash, FNV_PRIME);
        yield frame(`Multiply by the FNV prime 0x${fnvHex(FNV_PRIME)} modulo 2^32: ${fnvHex(hash)}.`, 3, i);
    }
    yield frame(`Done: FNV-1a of ${JSON.stringify(text)} is ${fnvHex(hash)}.`, 4);
}

const module: AlgorithmModule = {
    id: "fnv-hash",
    name: "FNV-1a Hash",
    category: "string",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { text: "Hello, world!" },
    visualType: "text",
    run,
    pseudocode: [
        "set hash to the 32-bit offset basis 2166136261",
        "for each byte of the input",
        "XOR the byte into hash",
        "multiply hash by the FNV prime 16777619 modulo 2^32",
        "done: return hash as the 32-bit fingerprint",
    ],
    education: {
        intuition:
            "FNV-1a treats the input as a stream of bytes and stirs each one into a 32-bit accumulator. XOR is cheap and reversible, while multiplication by an odd prime spreads every changed input bit across the whole word. Doing the XOR first makes the avalanche slightly better than the original FNV-1 order, which multiplies first.",
        invariants: [
            "After processing i bytes, the accumulator depends only on those i bytes and the fixed offset basis.",
            "Every step is a bijection on 32-bit words, because XOR with a constant and multiplication by an odd prime are both invertible modulo 2^32.",
            "The final value is always in the range 0 through 4294967295.",
        ],
        correctness:
            "The loop applies exactly the FNV-1a recurrence h0 = offset and h(i+1) = ((h(i) XOR b(i)) * prime) mod 2^32. Induction on i shows the accumulator equals the recurrence after each byte, so after the last byte it equals the definition of the hash. Math.imul computes the low 32 bits of the product exactly, which is the same as the product modulo 2^32.",
        complexityRationale:
            "Each byte costs one XOR and one 32-bit multiply, so time is linear in the input length. The accumulator and loop index are constant-size, so extra space is O(1) apart from the frames emitted for visualization.",
        uses: [
            "Fast hash tables and bloom filters that need a cheap string hash",
            "Deduplication and content fingerprinting in distributed systems",
            "Checksums for short identifiers where cryptographic strength is unnecessary",
        ],
        references: [
            "Fowler, Noll, Vo, and Eastlake, FNV Hash (Land, 1991; IETF draft, 2011)",
            "Knuth, The Art of Computer Programming, Volume 3, Section 6.4 on hashing",
        ],
        workedExample:
            'For "a" the UTF-8 byte is 0x61. Starting at 0x811c9dc5, XOR gives 0x811c9da4, and multiplying by 0x01000193 modulo 2^32 gives 0xe40c292c, which is the published FNV-1a value for "a".',
    },
};

export default module;
