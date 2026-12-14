/**
 * smaz-compression.ts – Small-String Dictionary Compression (smaz)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Very short strings have no room for an entropy-coder header, so smaz uses a
 * fixed shared dictionary of common English fragments instead. At each
 * position the encoder greedily takes the longest dictionary entry that
 * matches, emits its one-byte code, and advances. Bytes with no match are
 * collected into a literal run that is emitted as code 255, a length byte, and
 * the raw bytes. The decoder expands codes from the same dictionary and copies
 * literal runs, so no table has to travel with the message.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · D · L) for n bytes, D entries, and entry length L
 *   Space: O(n) for the code stream
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per emitted token: a dictionary fragment or a literal run.
 *   - Emitted tokens are GREEN; the newest token is YELLOW.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** A small original dictionary of frequent English fragments. */
export const SMAZ_DICTIONARY = [
    "the ",
    "and ",
    "ing",
    "ion",
    "tio",
    "ent",
    "for ",
    "her",
    "tha",
    "nth",
    "int",
    "ere",
    "ter",
    "est",
    "ers",
    "ati",
    "hat",
    "ate",
    "all",
    "eth",
    "hes",
    "ver",
    "his",
    "oft",
    "ith",
    "fth",
    "st ",
    "oth",
    "res",
    "ont",
    "e ",
    "s ",
    "t ",
    " a",
    " of",
    " to",
    " in",
    " is",
    " the",
    "quick",
    " brown",
    " fox",
    " jumps",
    " over",
    " lazy",
    " dog",
    "quick",
    "brown",
];

const LITERAL = 255;

/** Encode bytes with the shared dictionary and literal runs. */
export function encodeSmaz(bytes: number[]): number[] {
    const codes: number[] = [];
    let literal: number[] = [];
    const flush = (): void => {
        if (literal.length === 0) return;
        codes.push(LITERAL, literal.length, ...literal);
        literal = [];
    };
    let i = 0;
    while (i < bytes.length) {
        let best = -1;
        let bestLength = 0;
        for (let d = 0; d < SMAZ_DICTIONARY.length; d += 1) {
            const entry = SMAZ_DICTIONARY[d] as string;
            if (entry.length <= bestLength || i + entry.length > bytes.length) continue;
            let matches = true;
            for (let k = 0; k < entry.length; k += 1) {
                if (entry.charCodeAt(k) !== bytes[i + k]) {
                    matches = false;
                    break;
                }
            }
            if (matches) {
                best = d;
                bestLength = entry.length;
            }
        }
        if (best >= 0) {
            flush();
            codes.push(best + 1);
            i += bestLength;
        } else {
            literal.push(bytes[i] as number);
            i += 1;
            if (literal.length === 255) flush();
        }
    }
    flush();
    return codes;
}

/** Decode a smaz code stream. */
export function decodeSmaz(codes: number[]): number[] {
    const output: number[] = [];
    let i = 0;
    while (i < codes.length) {
        const code = codes[i] as number;
        i += 1;
        if (code === LITERAL) {
            const length = codes[i] as number;
            i += 1;
            for (let k = 0; k < length && i < codes.length; k += 1)
                output.push(codes[i++] as number);
        } else {
            const entry = SMAZ_DICTIONARY[code - 1] ?? "";
            for (const ch of entry) output.push(ch.charCodeAt(0));
        }
    }
    return output;
}

function tokenCells(tokens: string[], active: number): VisualEntity[] {
    if (tokens.length === 0) {
        return [
            {
                id: "cell-empty",
                type: "cell" as const,
                label: "-",
                value: "",
                state: "idle" as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: 0 },
            },
        ];
    }
    return tokens.map((token, index) => {
        let state: EntityState = "sorted";
        if (index === active) state = "comparing";
        return {
            id: `cell-${index}`,
            type: "cell" as const,
            label: token,
            value: token,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; bytes?: number[] } | null) ?? {};
    const bytes = Array.isArray(task.bytes)
        ? task.bytes.map((b) => b & 0xff).slice(0, 512)
        : [
              ...(typeof task.text === "string"
                  ? task.text
                  : "the quick brown fox jumps over the lazy dog!"),
          ]
              .map((ch) => ch.charCodeAt(0) & 0xff)
              .slice(0, 512);
    const codes = encodeSmaz(bytes);
    const decoded = decodeSmaz(codes);
    const roundTrip = decoded.join(",") === bytes.join(",");

    const tokens: string[] = [];
    let literal: number[] = [];
    const flush = (): void => {
        if (literal.length === 0) return;
        tokens.push(`lit:${literal.length}`);
        literal = [];
    };

    let step = 0;
    const frame = (description: string, line: number, active = tokens.length - 1): VisualFrame => ({
        stepNumber: step++,
        entities: tokenCells(tokens, active),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: {
            rows: 1,
            cols: Math.max(1, tokens.length),
            tokens: [...tokens],
            codes: [...codes],
            inputBytes: bytes.length,
            encodedBytes: codes.length,
            ratio: bytes.length === 0 ? 0 : Number((codes.length / bytes.length).toFixed(3)),
            roundTrip,
        },
    });

    yield frame(
        `Read ${bytes.length} byte(s) and load the shared ${SMAZ_DICTIONARY.length}-entry dictionary.`,
        0,
        -1,
    );
    let i = 0;
    while (i < bytes.length) {
        let best = -1;
        let bestLength = 0;
        for (let d = 0; d < SMAZ_DICTIONARY.length; d += 1) {
            const entry = SMAZ_DICTIONARY[d] as string;
            if (entry.length <= bestLength || i + entry.length > bytes.length) continue;
            let matches = true;
            for (let k = 0; k < entry.length; k += 1) {
                if (entry.charCodeAt(k) !== bytes[i + k]) {
                    matches = false;
                    break;
                }
            }
            if (matches) {
                best = d;
                bestLength = entry.length;
            }
        }
        yield frame(`At byte ${i}, search the dictionary for the longest matching entry.`, 1);
        if (best >= 0) {
            yield frame(`"${SMAZ_DICTIONARY[best]}" matches ${bestLength} byte(s).`, 2);
            if (literal.length > 0) {
                const pending = literal.length;
                flush();
                yield frame(`Flush ${pending} pending literal byte(s) before the code.`, 5);
            }
            tokens.push(`code:${best + 1}`);
            yield frame(
                `Emit code ${best + 1} for "${SMAZ_DICTIONARY[best]}" and advance ${bestLength} byte(s).`,
                3,
            );
            i += bestLength;
        } else {
            literal.push(bytes[i] as number);
            yield frame(
                `Byte ${bytes[i]} is not in the dictionary; add it to the literal run (${literal.length}).`,
                4,
            );
            i += 1;
            if (literal.length === 255) {
                flush();
                yield frame(`The literal run reached 255 bytes; flush it with a length byte.`, 5);
            }
        }
    }
    if (literal.length > 0) {
        const pending = literal.length;
        flush();
        yield frame(`Flush the final ${pending} literal byte(s) with a length byte.`, 5);
    }
    yield frame(
        `Decode ${codes.length} code(s) by expanding dictionary entries and copying literal runs; ${decoded.length} byte(s) recovered, match: ${roundTrip}.`,
        6,
    );
    yield frame(`Done: ${bytes.length} byte(s) became ${codes.length} code(s).`, 7);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A tiny message cannot amortize a Huffman table or a model header. smaz instead assumes a fixed dictionary shared by sender and receiver, so a whole common word costs one byte. Bytes outside the dictionary are grouped into runs so their overhead is a length byte per run rather than per byte. The result is modest compression with almost no setup cost.",
        invariants: [
            "Every dictionary code expands to the exact fragment stored at that index.",
            "A literal run always carries its own length and is copied verbatim.",
            "The decoder needs no information beyond the code stream and the shared dictionary.",
        ],
        correctness:
            "The encoder emits a code only when the dictionary fragment equals the input at that position, and advances by exactly the fragment length. Literal bytes are emitted in order inside a run tagged by its length. The decoder expands each code to the same fragment and copies each run's bytes, so by induction over emitted tokens it reproduces the input exactly.",
        complexityRationale:
            "At each byte the encoder compares against every dictionary entry, up to its length, giving O(n · D · L) in the worst case; the dictionary is fixed so this is linear in n for practical purposes. The code stream is at most the input length plus two bytes per literal run.",
        uses: [
            "Compressing short URLs, titles, and log keys",
            "Embedding a compact dictionary in memory-constrained firmware",
            "A cheap first stage before a general-purpose compressor",
        ],
        references: [
            "Sanfilippo, smaz: Small String Compression, 2006",
            "Salomon, Data Compression: The Complete Reference, Springer",
        ],
        workedExample:
            "For the text 'the fox', the encoder finds 'the ' in the dictionary and emits its code, then matches ' fox' and emits that code. The two codes replace nine bytes. A string such as 'zzz' has no entry, so it becomes a literal run: code 255, length 3, then the three bytes z.",
    },
    id: "smaz-compression",
    name: "smaz Small-String Compression",
    category: "string",
    complexity: { time: "O(n · D · L)", space: "O(n)" },
    defaultInput: { text: "the quick brown fox jumps over the lazy dog!" },
    visualType: "grid",
    run,
    pseudocode: [
        "read the input bytes and the shared dictionary",
        "at each position find the longest dictionary entry that matches",
        "if an entry matches, flush any pending literal bytes",
        "emit the entry code and advance by its length",
        "otherwise append the byte to the literal run",
        "flush a run as code 255, a length byte, and the raw bytes when it ends or reaches 255",
        "decode by expanding codes and copying literal runs",
        "done: return the code stream and the decoded bytes",
    ],
};

export default module;
