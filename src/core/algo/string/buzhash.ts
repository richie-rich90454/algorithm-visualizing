/**
 * buzhash.ts - Buzhash Rolling Hash.
 *
 * Buzhash hashes a sliding window with a table of pseudo-random 32-bit values
 * and rotate-left-xor. Hashing a window costs one rotation and one xor per
 * character, but sliding it costs only two table lookups: one to rotate the
 * leaving character out and one to rotate the entering character in. That
 * makes it a classic choice for chunking, plagiarism detection, and rsync-like
 * delta tools.
 *
 *   Time:  O(n) for n characters after the initial window
 *   Space: O(1) beyond the fixed 256-entry table
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

function splitmix32(seed: number): number {
    let z = (seed + 0x9e3779b9) >>> 0;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    return (z ^ (z >>> 16)) >>> 0;
}

function tableValue(byte: number): number {
    return splitmix32(Math.imul(byte + 1, 0x9e3779b1) >>> 0);
}

function rotl32(value: number, shift: number): number {
    const s = shift & 31;
    if (s === 0) return value >>> 0;
    return ((value << s) | (value >>> (32 - s))) >>> 0;
}

function clamp(value: number, lo: number, hi: number): number {
    return Math.max(lo, Math.min(hi, Math.trunc(value)));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; window?: number } | null) ?? {};
    const text = typeof task.text === "string" && task.text.length > 0 ? task.text : "abracadabra";
    const chars = text.split("");
    const window = clamp(typeof task.window === "number" ? task.window : 4, 1, chars.length);
    const codes = chars.map((char) => char.charCodeAt(0) & 0xff);

    const hashes: number[] = [];
    let h = 0;
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        start: number,
        length: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = makeCharacters(text).map((char) => {
            const index = Number(char.metadata["index"]);
            const state: EntityState = index >= start && index < start + length ? "comparing" : "idle";
            return { ...char, state };
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta: { hash: h >>> 0, window: text.slice(start, start + length), hashes: hashes.slice(), ...meta },
        };
    };

    yield frame(`Build the 256-entry table and set the window length to ${window}.`, 0, 0, window);
    step += 1;

    for (let k = 0; k < window; k += 1) {
        h = (rotl32(h, 1) ^ tableValue(codes[k] as number)) >>> 0;
        yield frame(`Fold "${chars[k]}" into the first window: H = rol(H, 1) xor T[${codes[k]}].`, 1, 0, k + 1, {
            charIndex: k,
        });
        step += 1;
    }
    hashes.push(h);
    yield frame(`Record the hash of the first window.`, 4, 0, window);
    step += 1;

    for (let start = 1; start + window <= chars.length; start += 1) {
        const outgoing = codes[start - 1] as number;
        const incoming = codes[start + window - 1] as number;

        h = (rotl32(h, 1) ^ tableValue(incoming)) >>> 0;
        yield frame(`Rotate in "${chars[start + window - 1]}": H = rol(H, 1) xor T[${incoming}].`, 2, start, window, {
            incoming,
        });
        step += 1;

        h = (h ^ rotl32(tableValue(outgoing), window % 32)) >>> 0;
        yield frame(
            `Cancel the leaving "${chars[start - 1]}": H = H xor rol(T[${outgoing}], ${window % 32}).`,
            3,
            start,
            window,
            { outgoing },
        );
        step += 1;

        hashes.push(h);
        yield frame(`Record the hash for the window starting at ${start}.`, 4, start, window);
        step += 1;
    }

    yield frame(`Done: ${hashes.length} window hash(es) computed for "${text}".`, 5, 0, window, { all: hashes.slice() });
}

const module: AlgorithmModule = {
    id: "buzhash",
    name: "Buzhash Rolling Hash",
    category: "string",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { text: "abracadabra", window: 4 },
    visualType: "text",
    run,
    pseudocode: [
        "build a fixed pseudo-random table T of 256 values and set the window length n",
        "hash the first window: H = rol(H, 1) xor T[char] for each character",
        "rotate in the entering character: H = rol(H, 1) xor T[in]",
        "remove the leaving character: H = H xor rol(T[out], n mod 32)",
        "record H for the new window and repeat until the text ends",
        "done: report every window hash",
    ],
    education: {
        intuition:
            "Treat the hash as a xor of table values, each rotated by its position in the window. Sliding by one shifts every surviving value one bit to the left, so one rotation of the whole hash updates all of them at once. Cancelling the leaving value and adding the entering one then costs two lookups instead of a full rehash.",
        invariants: [
            "After each slide, H equals the xor of rol(T[c], k) over the window, with k the distance from the window end.",
            "The window always has exactly n characters, so the removal rotation is n mod 32.",
            "The recorded hash list grows by exactly one per window.",
        ],
        correctness:
            "Let H = xor over positions i of rol(T[s[i]], n-1-i). Rotating left by one gives rol(T[s[i]], n-i), which is the contribution the leaving character would have at position n. The net update rol(H, 1) xor rol(T[out], n mod 32) xor T[in] cancels that contribution and adds the entering character at the last position, so it equals a fresh hash of the shifted window.",
        complexityRationale:
            "The first window costs n rotations and xors. Every later window costs two table lookups, two rotations, and two xors, so the total is O(n + text length). The table is fixed size and only a few scalars are stored.",
        uses: [
            "Content-defined chunking for deduplication and rsync",
            "Plagiarism and near-duplicate detection",
            "Rolling fingerprints in streaming data",
        ],
        references: [
            "Karp and Rabin, Efficient randomized pattern-matching algorithms, IBM Journal of Research and Development, 1987",
            "Broder, Some applications of Rabin's fingerprinting method, Sequences II, 1993",
        ],
        workedExample:
            "For the window \"abra\" the hash starts at 0 and folds a, b, r, a in order with rotate-then-xor. Sliding to \"brac\" removes a and adds c, which costs one rotation of T[a] plus one xor of T[c] instead of refolding all four characters.",
    },
};

export default module;
