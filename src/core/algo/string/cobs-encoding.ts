/**
 * cobs-encoding.ts - Consistent Overhead Byte Stuffing (COBS).
 *
 * COBS removes every zero byte from a payload by splitting it into blocks.
 * Each block starts with a code byte holding "block length + 1", followed by
 * the block's non-zero data bytes. A zero in the input ends the current block,
 * so the decoder knows to reinsert it. Because the encoded payload contains no
 * zero, a single zero is free to serve as a frame delimiter.
 *
 *   Time:  O(n) for n input bytes
 *   Space: O(n) for the encoded output
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function hex(value: number): string {
    return value.toString(16).toUpperCase().padStart(2, "0");
}

function cell(
    row: number,
    col: number,
    label: string,
    state: EntityState = "idle",
    value: number | string = label,
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function readBytes(input: unknown): number[] {
    const task = (input as { bytes?: unknown } | null) ?? {};
    const raw = Array.isArray(task.bytes) ? task.bytes : [0x11, 0x00, 0x22, 0x33, 0x00, 0x44];
    return raw.map((value) => (typeof value === "number" ? ((Math.trunc(value) % 256) + 256) % 256 : 0));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const bytes = readBytes(input);
    const output: number[] = [-1];
    let codeIndex = 0;
    let code = 1;
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        activeInput = -1,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        bytes.forEach((value, index) => {
            const state: EntityState = index === activeInput ? "comparing" : index < activeInput ? "sorted" : "idle";
            entities.push(cell(0, index, hex(value), state, value));
        });
        output.forEach((value, index) => {
            const reserved = value < 0;
            const state: EntityState = reserved ? "pivot" : index === codeIndex ? "active" : "sorted";
            entities.push(cell(1, index, reserved ? "code" : hex(value), state, reserved ? "code" : value));
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { code, codeIndex, encodedLength: output.length, ...meta },
        };
    };

    yield frame("Reserve one byte for the block length and set the counter to 1.", 0);
    step += 1;

    for (let index = 0; index < bytes.length; index += 1) {
        const byte = bytes[index] ?? 0;
        yield frame(`Read input byte ${hex(byte)}.`, 1, index);
        step += 1;

        if (byte !== 0) {
            output.push(byte);
            code += 1;
            yield frame(`${hex(byte)} is non-zero, so append it and raise the counter to ${code}.`, 2, index);
            step += 1;
        } else {
            output[codeIndex] = code;
            codeIndex = output.length;
            output.push(-1);
            code = 1;
            yield frame("A zero ends the block: write its length and open a new block.", 3, index);
            step += 1;
        }

        // A block holds at most 254 data bytes, so a full block is closed early.
        if (code === 255) {
            output[codeIndex] = code;
            codeIndex = output.length;
            output.push(-1);
            code = 1;
        }
    }

    output[codeIndex] = code;
    yield frame(`Store the final block length ${code}.`, 4);
    step += 1;

    const encoded = output.map((value) => value);
    yield frame("The payload has no 0 byte, so 0 can delimit frames.", 5, -1, { encoded });
}

const module: AlgorithmModule = {
    id: "cobs-encoding",
    name: "COBS Encoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { bytes: [0x11, 0x00, 0x22, 0x33, 0x00, 0x44] },
    visualType: "grid",
    run,
    pseudocode: [
        "output ← []; reserve one byte for the block length and set code ← 1",
        "for each input byte b:",
        "if b ≠ 0: append b and increment code",
        "else: store code in the reserved byte, then start a new block",
        "store the final code in the last block",
        "done: the payload has no 0 byte, so 0 is free as a delimiter",
    ],
    education: {
        intuition:
            "COBS turns an arbitrary payload into a payload with no zero bytes. It walks the input and copies non-zero bytes into the current block, keeping a counter of how many bytes the block holds. A zero byte is not copied; instead the block is closed and its length is written into the reserved code byte at the front. The decoder reads a code, copies that many minus one bytes, and reinserts a zero whenever the code is below 255 and more input follows.",
        invariants: [
            "Every block starts with a code byte equal to one plus its number of data bytes.",
            "The encoded payload contains no zero byte.",
            "Decoding the payload reproduces the original input exactly, including its zeros.",
        ],
        correctness:
            "Each non-zero input byte is appended to exactly one block, and each zero closes the current block and opens the next. The code byte of a block therefore equals its data length plus one, which is exactly what the decoder copies before emitting the zero that separated it from the next block. Concatenating the decoded blocks restores the input in order.",
        complexityRationale:
            "Each input byte is appended, or closes a block, at most once, so the loop runs in linear time. The output is at most one byte longer than the input per block, so the extra space is linear in the input size.",
        uses: [
            "Framing packets over serial links and PPP-style protocols",
            "Removing zero bytes before fixed-length or delimiter-based transport",
            "Small embedded protocols where escaping overhead must stay bounded",
        ],
        references: [
            "Cheshire and Baker, Consistent Overhead Byte Stuffing, IEEE/ACM Transactions on Networking, 1999",
            "RFC 1662, PPP in HDLC-like Framing, appendix on byte stuffing",
        ],
        workedExample:
            "For [11, 00, 22, 33, 00, 44] the blocks are [11], [22, 33], and [44]. The code bytes are 2, 3, and 2, so the payload is [02, 11, 03, 22, 33, 02, 44].",
    },
};

export default module;
