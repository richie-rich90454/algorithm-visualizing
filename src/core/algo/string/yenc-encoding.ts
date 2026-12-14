/**
 * yenc-encoding.ts – yEnc Binary-to-Text Encoding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * yEnc turns arbitrary bytes into mostly printable text with very little
 * overhead. Each byte is shifted by 42 modulo 256, so common binary values land
 * in the printable range. A few results are unsafe in a text transport – the
 * escape character itself, NUL, carriage return, and line feed – and those are
 * written as the escape byte followed by the shifted value plus 64 modulo 256.
 * The decoder reverses both steps.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – each input byte is transformed once
 *   Space: O(n) for the encoded text
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each character of the encoded output is one entity.
 *   - Newly written characters are YELLOW (comparing); older ones are GREEN.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const ESCAPE = 0x3d;

/** True for the shifted values that must be escaped in a text stream. */
function needsEscape(value: number): boolean {
    return value === ESCAPE || value === 0x00 || value === 0x0a || value === 0x0d;
}

/** Encode bytes with yEnc escaping. */
export function encodeYenc(bytes: number[]): number[] {
    const output: number[] = [];
    for (const byte of bytes) {
        const shifted = (byte + 42) & 0xff;
        if (needsEscape(shifted)) {
            output.push(ESCAPE, (shifted + 64) & 0xff);
        } else {
            output.push(shifted);
        }
    }
    return output;
}

/** Decode a yEnc byte stream. */
export function decodeYenc(encoded: number[]): number[] {
    const output: number[] = [];
    let i = 0;
    while (i < encoded.length) {
        const byte = encoded[i] as number;
        i += 1;
        if (byte === ESCAPE && i < encoded.length) {
            const next = encoded[i] as number;
            i += 1;
            output.push((next - 64 - 42) & 0xff);
        } else {
            output.push((byte - 42) & 0xff);
        }
    }
    return output;
}

function showByte(byte: number): string {
    if (byte >= 32 && byte <= 126) return String.fromCharCode(byte);
    return `\\x${byte.toString(16).padStart(2, "0")}`;
}

function showBytes(bytes: number[]): string {
    return bytes.map(showByte).join("");
}

function outputEntities(output: number[], activeFrom: number): VisualEntity[] {
    if (output.length === 0) {
        return [
            {
                id: "char-empty",
                type: "character" as const,
                label: "-",
                value: "",
                state: "idle" as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index: 0 },
            },
        ];
    }
    return output.map((byte, index) => {
        let state: EntityState = "sorted";
        if (index >= activeFrom) state = "comparing";
        return {
            id: `char-${index}`,
            type: "character" as const,
            label: showByte(byte),
            value: byte,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, byte },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; bytes?: number[] } | null) ?? {};
    const bytes = Array.isArray(task.bytes)
        ? task.bytes.map((b) => b & 0xff).slice(0, 256)
        : [...(typeof task.text === "string" ? task.text : "Hello\nyEnc!")].map(
              (ch) => ch.charCodeAt(0) & 0xff,
          );
    const encoded = encodeYenc(bytes);
    const decoded = decodeYenc(encoded);
    const roundTrip = decoded.join(",") === bytes.join(",");

    let step = 0;
    const output: number[] = [];
    const frame = (description: string, line: number, activeFrom = output.length): VisualFrame => ({
        stepNumber: step++,
        entities: outputEntities(output, activeFrom),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: {
            inputBytes: bytes.length,
            encodedBytes: output.length,
            output: showBytes(output),
            encoded: [...output],
            roundTrip,
        },
    });

    yield frame(`Read ${bytes.length} byte(s): ${showBytes(bytes)}.`, 0, 0);
    for (const byte of bytes) {
        const shifted = (byte + 42) & 0xff;
        yield frame(
            `Byte ${byte} becomes (${byte} + 42) mod 256 = ${shifted} (${showByte(shifted)}).`,
            1,
        );
        if (needsEscape(shifted)) {
            output.push(ESCAPE);
            yield frame(
                `${shifted} is unsafe in text, so write the escape byte ${ESCAPE} ('=').`,
                2,
            );
            const escaped = (shifted + 64) & 0xff;
            output.push(escaped);
            yield frame(
                `Write (${shifted} + 64) mod 256 = ${escaped} (${showByte(escaped)}) after the escape.`,
                3,
            );
        } else {
            output.push(shifted);
            yield frame(`Write ${showByte(shifted)} unchanged.`, 3);
        }
    }
    yield frame(
        `Decode the stream by undoing the shift: ${decoded.length} byte(s) recovered, round trip matches: ${roundTrip}.`,
        4,
    );
    yield frame(`yEnc output (${encoded.length} byte(s)): ${showBytes(encoded)}.`, 5);
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Binary data sent through a text channel must avoid a few dangerous byte values. yEnc simply shifts every byte by 42 so most values become printable, and escapes the handful that remain unsafe. The shift is reversible, and the escape is a single marker followed by a second shifted value, so the decoder always knows how many bytes to read.",
        invariants: [
            "Every unescaped output byte is the input byte plus 42 modulo 256.",
            "An escaped pair always starts with the escape byte and stores the original shifted value plus 64.",
            "The decoder consumes exactly the bytes the encoder wrote, so no input byte is lost or duplicated.",
        ],
        correctness:
            "For a byte whose shifted value is safe, the decoder subtracts 42 and recovers it exactly. For an unsafe value, the encoder writes the escape marker and the shifted value plus 64; the decoder recognizes the marker, subtracts 64 and then 42, and recovers the same byte. Since the marker never appears unescaped, the parse is unambiguous, and a round trip returns the original sequence.",
        complexityRationale:
            "Each input byte produces one or two output bytes and is visited once by the encoder and once by the decoder, so both run in linear time. The output is at most twice the input, which is linear space.",
        uses: [
            "Posting binary attachments to Usenet newsgroups",
            "Moving binary files through text-only mail or chat channels",
            "A lightweight alternative to Base64 when overhead matters",
        ],
        references: [
            "J. Orost, The yEnc Binary-to-Text Encoding, 2001",
            "Josefsson, RFC 4648: The Base16, Base32, and Base64 Data Encodings, 2006",
        ],
        workedExample:
            "The byte 19 shifts to 61, which is the escape character '=', so the encoder writes '=' followed by (61 + 64) mod 256 = 125, the character '}'. The decoder sees '=', subtracts 64 to get 61, then subtracts 42 to recover 19. A byte like 65 shifts to 107 ('k') and is written directly; the decoder just subtracts 42.",
    },
    id: "yenc-encoding",
    name: "yEnc Encoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { bytes: [72, 105, 19, 224, 227, 33] },
    visualType: "text",
    run,
    pseudocode: [
        "read the input bytes",
        "for each byte add 42 modulo 256",
        "if the result is the escape byte, NUL, carriage return, or line feed, escape it",
        "write the escape byte followed by the result plus 64 modulo 256, or the result unchanged",
        "decode by subtracting 64 and 42 after an escape, otherwise subtract 42",
        "done: return the encoded text and the decoded bytes",
    ],
};

export default module;
