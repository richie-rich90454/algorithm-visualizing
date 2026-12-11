/**
 * ascii85-encoding.ts - ASCII85 (Base85) encoding.
 *
 * ASCII85 packs four input bytes into five printable characters. The four
 * bytes are read as one 32-bit number and written in base 85, most significant
 * digit first, with 33 added to every digit so the result uses the range
 * "!" (33) through "u" (117). A group of four zero bytes is shortened to the
 * single letter "z", and a short final group emits only one more character
 * than it has bytes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n input bytes
 *   Space: O(n) for the encoded text
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const OFFSET = 33;

function hex(value: number): string {
    return value.toString(16).toUpperCase().padStart(2, "0");
}

/** Byte cells on the top row, with the current group highlighted. */
function byteCells(bytes: number[], activeFrom: number, activeTo: number): VisualEntity[] {
    return bytes.map((value, index) => {
        const state: EntityState =
            index >= activeFrom && index <= activeTo
                ? "comparing"
                : index < activeFrom
                  ? "sorted"
                  : "idle";
        return {
            id: `byte-${index}`,
            type: "cell" as const,
            label: hex(value),
            value,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index },
        };
    });
}

/** Output characters on the bottom row. */
function outputCells(text: string, done = false): VisualEntity[] {
    return text.split("").map((char, index) => ({
        id: `out-${index}`,
        type: "cell" as const,
        label: char,
        value: char,
        state: (done
            ? "sorted"
            : index === text.length - 1
              ? "comparing"
              : "sorted") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 1, col: index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "Hello!";
    const bytes = Array.from(new TextEncoder().encode(text));
    let output = "";
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        activeFrom: number,
        activeTo: number,
        done = false,
    ): VisualFrame => ({
        stepNumber: step,
        entities: [...byteCells(bytes, activeFrom, activeTo), ...outputCells(output, done)],
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { bytes: bytes.slice(), output },
    });

    yield frame(`Encode ${bytes.length} byte(s) of "${text}" as ASCII85.`, 0, -1, -1);
    step += 1;

    for (let start = 0; start < bytes.length; start += 4) {
        const group = bytes.slice(start, start + 4);
        yield frame(
            `Take group ${start / 4 + 1}: ${group.map(hex).join(" ")}.`,
            1,
            start,
            start + group.length - 1,
        );
        step += 1;

        const padded = group.slice();
        while (padded.length < 4) padded.push(0);
        if (group.length < 4) {
            yield frame(
                `Short group: pad it with zeros to ${padded.map(hex).join(" ")}.`,
                2,
                start,
                start + group.length - 1,
            );
            step += 1;
        }

        const value =
            ((padded[0] ?? 0) * 256 + (padded[1] ?? 0)) * 65536 +
            (padded[2] ?? 0) * 256 +
            (padded[3] ?? 0);

        if (group.length === 4 && value === 0) {
            output += "z";
            yield frame('All four bytes are zero: append the shorthand "z".', 3, start, start + 3);
            step += 1;
            continue;
        }

        yield frame(
            `The group is not all zero, so keep it as five digits.`,
            3,
            start,
            start + group.length - 1,
        );
        step += 1;

        yield frame(
            `Reading the four bytes big-endian gives the number ${value}.`,
            4,
            start,
            start + group.length - 1,
        );
        step += 1;

        let rest = value;
        const digits: number[] = [];
        for (let index = 0; index < 5; index += 1) {
            digits.unshift(rest % 85);
            rest = Math.floor(rest / 85);
        }
        const encoded = digits.map((digit) => String.fromCharCode(digit + OFFSET)).join("");
        output += encoded;
        yield frame(
            `Five base-85 digits, each shifted by 33, give "${encoded}".`,
            5,
            start,
            start + group.length - 1,
        );
        step += 1;

        if (group.length < 4) {
            const keep = group.length + 1;
            output = output.slice(0, output.length - (5 - keep));
            yield frame(
                `Keep only ${keep} of the digits for the short group: "${encoded.slice(0, keep)}".`,
                6,
                start,
                start + group.length - 1,
            );
            step += 1;
        }
    }

    yield frame(`Done: "${output}".`, 7, -1, -1, true);
}

const module: AlgorithmModule = {
    id: "ascii85-encoding",
    name: "ASCII85 Encoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "Hello!" },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the input bytes and an empty output",
        "take the next group of up to four bytes",
        "if the group is short, pad it with zero bytes",
        'if the group is four zero bytes, append "z" and continue',
        "otherwise read the group as a 32-bit big-endian number",
        "emit five base-85 digits by repeated division, adding 33 to each",
        "for a short group keep only (bytes + 1) of those digits",
        "done: return the ASCII85 text",
    ],
    education: {
        intuition:
            "ASCII85 spends five printable characters on every four bytes. It reads the four bytes as one big number, writes that number in base 85, and shifts each digit into the printable range. The zero-group shortcut keeps long runs of zeros short.",
        invariants: [
            'Every emitted character lies between "!" (33) and "u" (117), or is the shorthand "z".',
            'Each full group of four bytes contributes exactly five characters, or one "z".',
            "The last group contributes one character more than the number of bytes it holds.",
        ],
        correctness:
            'Four bytes hold a number below 2^32, and 85^5 is larger than 2^32, so five base-85 digits always represent it. Adding 33 maps digit 0 to "!" and digit 84 to "u". A decoder subtracts 33, rebuilds the number, and splits it back into the four original bytes, so the encoding is reversible.',
        complexityRationale:
            "Each byte is read once and each group performs a constant amount of arithmetic, so the work is linear in the input length. The output holds five characters per four bytes, which is also linear.",
        uses: [
            "PostScript and PDF embedded data streams",
            "Transporting binary data through text-only channels",
            "Teaching radix conversion and bit packing",
        ],
        references: [
            "Adobe Systems, PostScript Language Reference Manual, 3rd edition, 1999",
            "RFC 1924, A Compact Representation of IPv6 Addresses, 1996",
            "Python base64 module documentation for a85encode",
        ],
        workedExample:
            'The four bytes of "Man " form the number 1298230816. In base 85 its five digits are 24, 73, 80, 78, 61, which shifted by 33 become "9jqo^".',
    },
};

export default module;
