/**
 * uuencode.ts – Unix-to-Unix Encoding (uuencode)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Uuencode turns arbitrary bytes into printable text so they can travel over
 * mail and news systems that only carry 7-bit characters. Each group of three
 * bytes becomes four characters: the 24-bit group is split into four six-bit
 * fields and every field is stored as field + 32, which lands in the printable
 * range. Each output line starts with a length character (line bytes + 32) so
 * the decoder knows how many bytes to keep, and a line holding a single
 * backtick marks the end.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – each input byte is packed once
 *   Space: O(n) for the encoded text
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The input text stays on the left; the encoded text grows on the right.
 *   - Newly emitted characters are YELLOW (comparing).
 *   - Characters already written are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The 24-bit packing is the heart to teach.
 *   - A final group shorter than three bytes is padded with zero bytes, and the
 *     length character tells the decoder to discard the padding.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

const BYTES_PER_LINE = 45;

/**
 * Build the frame entities for the input and the encoded text so far.
 *
 * @param text The original input text.
 * @param encoded The encoded text produced so far, newlines included.
 * @param activeFrom First output index to paint as newly emitted, or -1.
 * @returns Character entities for the text layout.
 */
function makeView(text: string, encoded: string, activeFrom = -1): VisualEntity[] {
    const shown = encoded.replace(/\n/g, "⏎");
    const display = `${text} => ${shown}`;
    const outputStart = text.length + 4;
    return makeCharacters(display).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (index >= outputStart) {
            const isNew = activeFrom >= 0 && index >= outputStart + activeFrom;
            state = isNew ? "comparing" : "sorted";
        }
        return { ...char, state };
    });
}

/**
 * The uuencode generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "Hello";
    const bytes = Array.from(new TextEncoder().encode(text));

    let step = 0;
    let encoded = "";
    let lineCount = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        activeFrom = -1,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeView(text, encoded, activeFrom),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { bytes: bytes.length, lines: lineCount, output: encoded, ...extra },
    });

    yield frame(`Encoding ${bytes.length} byte(s) of "${text}" with uuencode.`, 0);

    for (let start = 0; start < bytes.length; start += BYTES_PER_LINE) {
        const chunk = bytes.slice(start, start + BYTES_PER_LINE);
        yield frame(`Line ${lineCount + 1}: take ${chunk.length} input byte(s).`, 1, -1, { lineBytes: chunk.length });

        const beforeLength = encoded.length;
        encoded += String.fromCharCode(chunk.length + 32);
        yield frame(
            `Write the length character "${String.fromCharCode(chunk.length + 32)}" (${chunk.length} + 32).`,
            2,
            beforeLength,
        );

        for (let offset = 0; offset < chunk.length; offset += 3) {
            const b0 = chunk[offset] ?? 0;
            const b1 = chunk[offset + 1] ?? 0;
            const b2 = chunk[offset + 2] ?? 0;
            const used = Math.min(3, chunk.length - offset);
            yield frame(
                `Group [${b0}, ${b1}, ${b2}] holds ${used} real byte(s) and zero padding.`,
                3,
                -1,
                { groupStart: offset, used },
            );

            const packed = (b0 << 16) | (b1 << 8) | b2;
            yield frame(`Pack the group into the 24-bit value ${packed}.`, 4, -1, { packed });

            for (const shift of [18, 12, 6, 0]) {
                const field = (packed >> shift) & 63;
                yield frame(`Take the six-bit field ${field} at shift ${shift}.`, 5, -1, { field, shift });

                const beforeChar = encoded.length;
                const char = String.fromCharCode(field + 32);
                encoded += char;
                yield frame(`Emit "${char}" for ${field} + 32.`, 6, beforeChar, { field, char });
            }
        }

        encoded += "\n";
        lineCount += 1;
    }

    const beforeTerminator = encoded.length;
    encoded += "`\n";
    yield frame("Append the zero-length terminator line \"`\".", 7, beforeTerminator);

    yield frame(`Done: ${lineCount} line(s), ${encoded.length} encoded characters.`, 8, -1, {
        encodedLength: encoded.length,
    });
}

/** The UUencode module, registered with the engine. */
const module: AlgorithmModule = {
    id: "uuencode",
    name: "UUencode",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "Hello" },
    visualType: "text",
    run,
    pseudocode: [
        "read the input bytes and start an empty encoded line",
        "for each line, take at most 45 input bytes",
        "write the line length plus 32 as the first character",
        "for each group of up to three bytes",
        "pack the bytes into a 24-bit number, padding missing bytes with zeros",
        "for each of the four six-bit fields, highest first",
        "emit field + 32 as a printable character",
        "append the terminating zero-length line",
        "done: report the complete encoded text",
    ],
    education: {
        intuition:
            "Uuencode is a bridge between binary data and text-only channels. It treats every three bytes as one 24-bit number, slices that number into four six-bit pieces, and shifts each piece into the printable range by adding 32. A length character on every line lets the decoder drop the zero padding at the end.",
        invariants: [
            "Every output character is printable because each six-bit field is at most 63 and 63 + 32 is 95.",
            "The length character equals the number of real bytes on its line plus 32.",
            "Four output characters always carry exactly three input bytes, with zero padding only in the final group.",
        ],
        correctness:
            "Splitting a 24-bit group into four six-bit fields is a bijection, so the decoder can reassemble the original three bytes by reversing the shifts. Because the length character records how many bytes were real, the decoder discards any padded bytes from the last group. Concatenating the groups of a line therefore reproduces the line's bytes exactly, and the terminator line stops the decoder.",
        complexityRationale:
            "Each input byte is read once and each six-bit field is emitted once, so the work is proportional to the input size. The output is about four thirds of the input size, which is also linear.",
        uses: [
            "Sending binary attachments over mail and news",
            "Embedding binary blobs in plain-text configuration files",
            "Teaching bit packing and printable-range encodings",
        ],
        references: [
            "uuencode(1) and uudecode(1) manual pages, 4.2BSD Unix",
            "IEEE Std 1003.1 (POSIX), uuencode utility",
        ],
        workedExample:
            "For \"Hello\" the first group is [72, 101, 108], packed as 72 * 65536 + 101 * 256 + 108 = 4744556. Its four six-bit fields are 18, 6, 21, 44, which become \"2&5L\" after adding 32. The line starts with the length character for five bytes, and a final backtick line ends the stream.",
    },
};

export default module;
