/**
 * mime-encoded-word-decoding.ts - RFC 2047 encoded-word decoding.
 *
 * Email headers may only carry ASCII, so non-ASCII text is wrapped in
 * encoded words of the form `=?charset?B?base64?=` or
 * `=?charset?Q?quoted-text?=`. This module scans a header, decodes every
 * encoded word, and merges words that are separated only by whitespace.
 *
 *   Time:  O(n) for n header characters
 *   Space: O(n) for the decoded output
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface Word {
    start: number;
    end: number;
    charset: string;
    encoding: string;
    encoded: string;
    decoded: string;
}

interface Parsed {
    words: Word[];
    errorAt: number;
}

/** Decode standard base64 text into bytes, ignoring padding and whitespace. */
function decodeBase64(text: string): number[] {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const bytes: number[] = [];
    let buffer = 0;
    let bits = 0;
    for (const ch of text) {
        const value = alphabet.indexOf(ch);
        if (value < 0) {
            continue;
        }
        buffer = (buffer << 6) | value;
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            bytes.push((buffer >> bits) & 0xff);
        }
    }
    return bytes;
}

/** Decode the Q encoding: `_` is a space and `=XX` is a raw byte. */
function decodeQ(text: string): number[] {
    const bytes: number[] = [];
    for (let i = 0; i < text.length; i += 1) {
        const ch = text[i] as string;
        if (ch === "_") {
            bytes.push(0x20);
        } else if (ch === "=" && i + 2 < text.length) {
            const value = Number.parseInt(text.slice(i + 1, i + 3), 16);
            if (Number.isNaN(value)) {
                bytes.push(0x3d);
            } else {
                bytes.push(value & 0xff);
                i += 2;
            }
        } else {
            bytes.push(ch.charCodeAt(0) & 0xff);
        }
    }
    return bytes;
}

/** Decode bytes as UTF-8, falling back to Latin-1 for any other charset label. */
function bytesToText(bytes: number[], charset: string): string {
    // RFC 2047 allows a language suffix such as "UTF-8*en"; it does not change the charset.
    const label = charset.toLowerCase().split("*")[0] ?? "";
    if (label !== "utf-8" && label !== "utf8") {
        return bytes.map((byte) => String.fromCharCode(byte)).join("");
    }
    let out = "";
    for (let i = 0; i < bytes.length;) {
        const b = bytes[i] ?? 0;
        if (b < 0x80) {
            out += String.fromCharCode(b);
            i += 1;
        } else if ((b & 0xe0) === 0xc0 && i + 1 < bytes.length) {
            out += String.fromCharCode(((b & 0x1f) << 6) | ((bytes[i + 1] ?? 0) & 0x3f));
            i += 2;
        } else if ((b & 0xf0) === 0xe0 && i + 2 < bytes.length) {
            out += String.fromCharCode(
                ((b & 0x0f) << 12) |
                    (((bytes[i + 1] ?? 0) & 0x3f) << 6) |
                    ((bytes[i + 2] ?? 0) & 0x3f),
            );
            i += 3;
        } else if ((b & 0xf8) === 0xf0 && i + 3 < bytes.length) {
            const codePoint =
                ((b & 0x07) << 18) |
                (((bytes[i + 1] ?? 0) & 0x3f) << 12) |
                (((bytes[i + 2] ?? 0) & 0x3f) << 6) |
                ((bytes[i + 3] ?? 0) & 0x3f);
            out += String.fromCodePoint(
                codePoint <= 0x10ffff && (codePoint < 0xd800 || codePoint > 0xdfff)
                    ? codePoint
                    : 0xfffd,
            );
            i += 4;
        } else {
            out += "\uFFFD";
            i += 1;
        }
    }
    return out;
}

/** Find every well-formed encoded word, stopping at the first malformed one. */
function parseHeader(header: string): Parsed {
    const words: Word[] = [];
    let errorAt = -1;
    let pos = 0;
    while (pos + 1 < header.length) {
        const start = header.indexOf("=?", pos);
        if (start < 0) {
            break;
        }
        const charsetEnd = header.indexOf("?", start + 2);
        if (charsetEnd < 0) {
            errorAt = start;
            break;
        }
        const encEnd = header.indexOf("?", charsetEnd + 1);
        if (encEnd < 0) {
            errorAt = charsetEnd;
            break;
        }
        const textEnd = header.indexOf("?=", encEnd + 1);
        if (textEnd < 0) {
            errorAt = encEnd;
            break;
        }
        const charset = header.slice(start + 2, charsetEnd);
        const encoding = header.slice(charsetEnd + 1, encEnd).toUpperCase();
        const encoded = header.slice(encEnd + 1, textEnd);
        if (charset.length === 0 || (encoding !== "B" && encoding !== "Q")) {
            errorAt = charsetEnd;
            break;
        }
        const bytes = encoding === "B" ? decodeBase64(encoded) : decodeQ(encoded);
        words.push({
            start,
            end: textEnd + 2,
            charset,
            encoding,
            encoded,
            decoded: bytesToText(bytes, charset),
        });
        pos = textEnd + 2;
    }
    return { words, errorAt };
}

/** Build the header characters, coloring the consumed prefix and the active word. */
function makeText(header: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(header, "mime").map((entity) => {
        const index = Number(entity.metadata["index"]);
        return { ...entity, state: states.get(index) ?? "idle" };
    });
}

/** Paint [start, end) as a highlighted span and the cursor as comparing. */
function spanStates(start: number, end: number, cursor: number): Map<number, EntityState> {
    const states = new Map<number, EntityState>();
    for (let i = 0; i < cursor; i += 1) {
        states.set(i, "sorted");
    }
    for (let i = start; i < end; i += 1) {
        states.set(i, "highlight");
    }
    if (cursor >= 0 && cursor < Number.MAX_SAFE_INTEGER) {
        states.set(cursor, "comparing");
    }
    return states;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { header?: string } | null) ?? {};
    const header =
        typeof task.header === "string"
            ? task.header.slice(0, 320)
            : "Subject: =?UTF-8?B?SGVsbG8=?= =?UTF-8?B?V29ybGQ=?= and =?ISO-8859-1?Q?caf=E9?=!";
    const parsed = parseHeader(header);

    let step = 0;
    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeText(header, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { words: parsed.words.length, ...meta },
    });

    yield frame(new Map(), `Scan the header of length ${header.length} for "=?".`, 0, {
        decoded: "",
    });
    step += 1;

    for (const word of parsed.words) {
        yield frame(
            spanStates(word.start, word.end, word.start + 2),
            `Read the charset label "${word.charset}".`,
            1,
            {
                charset: word.charset,
            },
        );
        step += 1;

        yield frame(
            spanStates(word.start, word.end, word.end - 2),
            `Read the encoding tag "${word.encoding}".`,
            2,
            {
                charset: word.charset,
                encoding: word.encoding,
            },
        );
        step += 1;

        yield frame(
            spanStates(word.start, word.end, word.end - 2),
            `Read the encoded text "${word.encoded}" up to the closing "?=".`,
            3,
            { encodedLength: word.encoded.length },
        );
        step += 1;

        yield frame(
            spanStates(word.start, word.end, word.end - 2),
            word.encoding === "B"
                ? `Decode "${word.encoded}" as base64 with charset ${word.charset}.`
                : `Decode "${word.encoded}" as Q-encoding, turning _ into spaces.`,
            word.encoding === "B" ? 4 : 5,
            { decodedWord: word.decoded },
        );
        step += 1;
    }

    let merged = "";
    let cursor = 0;
    let previous: Word | undefined;
    for (const word of parsed.words) {
        const between = header.slice(cursor, word.start);
        const glue = previous !== undefined && /^\s*$/.test(between) ? "" : between;
        merged += glue + word.decoded;
        cursor = word.end;
        previous = word;
        yield frame(
            spanStates(word.end, word.end, word.end),
            `Merge "${word.decoded}" into the output, which is now "${merged}".`,
            6,
            { merged: merged.slice(0, 80) },
        );
        step += 1;
    }
    merged += header.slice(cursor);

    const errorStates = new Map<number, EntityState>();
    for (let i = 0; i < header.length; i += 1) {
        errorStates.set(i, parsed.errorAt >= 0 && i === parsed.errorAt ? "error" : "sorted");
    }
    yield frame(
        errorStates,
        parsed.errorAt >= 0
            ? `Malformed encoded word at index ${parsed.errorAt}; kept the surrounding text.`
            : `Done: the header decodes to "${merged}".`,
        7,
        { decoded: merged as MetaValue, errorAt: parsed.errorAt },
    );
}

const module: AlgorithmModule = {
    id: "mime-encoded-word-decoding",
    name: "MIME Encoded-Word Decoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        header: "Subject: =?UTF-8?B?SGVsbG8=?= =?UTF-8?B?V29ybGQ=?= and =?ISO-8859-1?Q?caf=E9?=!",
    },
    visualType: "text",
    run,
    pseudocode: [
        "scan the header for the next encoded word =?...?=",
        "read the charset label up to the first ?",
        "read the encoding tag B or Q up to the next ?",
        "read the encoded text up to the closing ?=",
        "decode B words as base64 into bytes",
        "decode Q words as quoted-printable, with _ as space",
        "merge adjacent words separated only by whitespace",
        "done: report the decoded header text",
    ],
    education: {
        intuition:
            "Header fields are ASCII, so a mail agent hides non-ASCII text inside encoded words. Each word names its charset, picks base64 (B) or a small quoted form (Q), and ends with ?=. A decoder finds these words, turns them back into bytes, interprets the bytes with the named charset, and drops the whitespace between words that were split only to satisfy line limits.",
        invariants: [
            "Every decoded word starts with =? and ends with its matching ?=.",
            "The bytes of a word are interpreted with that word's own charset label.",
            "Whitespace between two adjacent encoded words is layout, not content, so it is discarded.",
        ],
        correctness:
            "The scanner only accepts a word when the charset, the B or Q tag, and the closing ?= are all present, so each accepted span is a complete encoded word. Base64 and Q decoding invert the two encodings byte for byte, and the charset conversion maps those bytes to characters. Merging keeps text outside words and drops only the whitespace between adjacent words, which is exactly the rule in RFC 2047.",
        complexityRationale:
            "Each character of the header is examined a constant number of times while scanning and while merging. Decoding touches each encoded character once, so the total work is linear in the header length. The output and the per-word records each hold at most O(n) characters.",
        uses: [
            "Rendering internationalized email subjects and display names",
            "Decoding archived mail and MIME headers in clients",
            "Sanitizing headers before showing them in a web interface",
        ],
        references: [
            "Moore, MIME (Multipurpose Internet Mail Extensions) Part Three: Message Header Extensions for Non-ASCII Text, RFC 2047, 1996",
            "Freed and Borenstein, Multipurpose Internet Mail Extensions, RFC 2045, 1996",
        ],
        workedExample:
            'For "=?UTF-8?B?SGVsbG8=?= =?UTF-8?B?V29ybGQ=?= and =?ISO-8859-1?Q?caf=E9?=!" the two adjacent UTF-8 words decode to "Hello" and "World" and merge without the space, while the Q word turns caf=E9 into "café". The final text is "HelloWorld and café!".',
    },
};

export default module;
