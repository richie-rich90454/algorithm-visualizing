/**
 * truncated-binary-coding.ts - Truncated binary code for a fixed alphabet.
 *
 * For an alphabet of n symbols, let k = floor(log2 n) and u = 2^(k+1) - n.
 * The first u symbols are written with k bits; the remaining n - u symbols are
 * written as x + u with k + 1 bits. The code is complete and prefix-free and is
 * the shortest possible fixed-length code for an alphabet of size n.
 *
 *   Time:  O(1) per symbol
 *   Space: O(n) for the code table
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Entry {
    symbol: number;
    code: string;
}

function table(n: number): { k: number; u: number; entries: Entry[] } {
    const k = 31 - Math.clz32(n);
    const u = (1 << (k + 1)) - n;
    const entries: Entry[] = [];
    for (let x = 0; x < n; x += 1) {
        const value = x < u ? x : x + u;
        const width = x < u ? k : k + 1;
        entries.push({ symbol: x, code: value.toString(2).padStart(width, "0") });
    }
    return { k, u, entries };
}

function decode(code: string, n: number): number {
    const k = 31 - Math.clz32(n);
    const u = (1 << (k + 1)) - n;
    const first = k === 0 ? 0 : parseInt(code.slice(0, k), 2);
    if (first < u) return first;
    const bit = code[k] === "1" ? 1 : 0;
    return ((first << 1) | bit) - u;
}

function bitEntities(code: string): VisualEntity[] {
    if (code.length === 0) {
        return [{
            id: "bit-empty", type: "character" as const, label: "0 bits", value: "empty",
            state: "idle" as EntityState, x: 0, y: 0, width: 0, height: 0, metadata: { index: 0 },
        }];
    }
    return [...code].map((b, i) => ({
        id: `bit-${i}`, type: "character" as const, label: b, value: b,
        state: "sorted" as EntityState, x: 0, y: 0, width: 0, height: 0, metadata: { index: i },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const cfg = (input as { alphabet?: number } | null) ?? {};
    const raw = Number.isInteger(cfg.alphabet) && (cfg.alphabet as number) >= 1 && (cfg.alphabet as number) <= 64
        ? (cfg.alphabet as number)
        : 5;
    const n = raw;
    const { k, u, entries } = table(n);
    let step = 0;

    const frame = (code: string, description: string, line: number, meta: Record<string, number | string | boolean>): VisualFrame => ({
        stepNumber: step,
        entities: bitEntities(code),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: { n, k, u, ...meta },
    });

    yield frame("", `Alphabet size ${n}: k = ${k} and u = ${(1 << (k + 1)) - n}, so ${u} symbols use ${k} bits.`, 0, {});
    step += 1;

    for (const entry of entries) {
        yield frame(entry.code, `Symbol ${entry.symbol}: ${entry.symbol < u ? "short" : "long"} code ${entry.code || "(empty)"}.`, 1, { symbol: entry.symbol, width: entry.code.length });
        step += 1;
        yield frame(entry.code, `Symbol ${entry.symbol} is ${entry.symbol < u ? `written directly in ${k} bits` : `shifted by u to ${entry.symbol + u} and written in ${k + 1} bits`}.`, entry.symbol < u ? 2 : 3, { symbol: entry.symbol });
        step += 1;
    }

    const checks: boolean[] = [];
    for (const entry of entries) {
        yield frame(entry.code, `Decode ${entry.code || "(empty)"}: read the first ${k} bits.`, 4, { symbol: entry.symbol });
        step += 1;
        const first = k === 0 ? 0 : parseInt(entry.code.slice(0, k), 2);
        if (first < u) {
            yield frame(entry.code, `The value ${first} is below u, so the symbol is ${first}.`, 5, { symbol: entry.symbol });
        } else {
            const bit = entry.code[k] === "1" ? 1 : 0;
            yield frame(entry.code, `The value ${first} is at least u, so read one more bit ${bit} and get ${((first << 1) | bit) - u}.`, 6, { symbol: entry.symbol });
        }
        step += 1;
        checks.push(decode(entry.code, n) === entry.symbol);
    }

    yield frame("", `All ${checks.length} codes decode back to their symbols: ${checks.every(Boolean)}.`, 0, { roundTrip: checks.every(Boolean) });
}

const module: AlgorithmModule = {
    id: "truncated-binary-coding",
    name: "Truncated Binary Coding",
    category: "string",
    complexity: { time: "O(1)", space: "O(n)" },
    defaultInput: { alphabet: 5 },
    visualType: "text",
    run,
    pseudocode: [
        "given alphabet size n, set k = floor(log2 n) and u = 2^(k+1) - n",
        "for each symbol x from 0 to n-1",
        "if x is below u, write x in exactly k bits",
        "otherwise write x + u in exactly k + 1 bits",
        "to decode, read the first k bits as v",
        "if v is below u the symbol is v",
        "otherwise read one more bit b and the symbol is 2v + b - u",
    ],
    education: {
        intuition:
            "A fixed alphabet of size n rarely fills a power of two, so plain binary codes waste patterns. Truncated binary uses the shortest codes for the first u symbols and one extra bit for the rest, where u is the number of unused patterns in the shorter length. The result is a complete prefix code that is as short as possible on average for a uniform alphabet.",
        invariants: [
            "Every code has length k or k + 1.",
            "The shorter codes are exactly 0 through u - 1, so no longer code starts with one of them.",
            "The number of codewords equals n, and every codeword is distinct.",
        ],
        correctness:
            "The short codes cover the values 0 through u - 1. A long code is x + u for x >= u, so its first k bits are at least u, which is exactly how the decoder distinguishes the two cases. Shifting the long value right after subtracting u recovers x. Since the two ranges do not overlap and together cover n values, decoding is exact and the code is prefix-free.",
        complexityRationale:
            "The parameters k and u come from a bit length, and each symbol is encoded or decoded with a constant number of bit operations. Building the whole table costs O(n) time and space; a single lookup is O(1).",
        uses: [
            "Huffman coding of nearly uniform alphabets",
            "Encoding small fixed alphabets inside DEFLATE-style formats",
            "Storing packed fields where the range is not a power of two",
        ],
        references: [
            "Knuth, D. The Art of Computer Programming, Vol. 1, Section 2.3.4.5",
            "Sayood, K. Introduction to Data Compression, Morgan Kaufmann",
            "Salomon, D. Data Compression: The Complete Reference, Springer",
        ],
        workedExample:
            "For n = 5, k = 2 and u = 3. Symbols 0, 1, and 2 use two bits: 00, 01, 10. Symbols 3 and 4 are shifted to 6 and 7 and use three bits: 110 and 111. Decoding 110 reads 11, sees 3 >= 3, reads the extra 0, and returns 6 - 3 = 3.",
    },
};

export default module;
