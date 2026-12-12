/**
 * websocket-frame-parsing.ts – WebSocket Frame Parsing (RFC 6455)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A WebSocket connection carries frames rather than a raw byte stream. Each
 * frame starts with two header bytes: the first holds FIN, three reserved bits,
 * and a 4-bit opcode; the second holds a MASK flag and a 7-bit payload length.
 * A length of 126 means a 16-bit length follows, and 127 means a 64-bit length.
 * When MASK is set, a 4-byte masking key precedes the payload and every payload
 * byte is XORed with that key, cycling every four bytes. FIN tells the receiver
 * whether the message is complete or continues in a later frame.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – every byte is read once
 *   Space: O(f) – one record per frame
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every byte of the stream is a cell in one row.
 *   - Bytes already consumed are GRAY (visited).
 *   - The header, length, mask, and payload of the current frame are YELLOW.
 *   - The completed frame is announced in the caption.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The payload length is always known before the payload is read.
 *   - Masking is symmetric: applying the key twice restores the payload.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Cursor {
    pos: number;
}

interface ParsedFrame {
    fin: boolean;
    opcode: number;
    opcodeName: string;
    masked: boolean;
    length: number;
    payload: string;
}

const OPCODE_NAMES: Record<number, string> = {
    0x0: "continuation",
    0x1: "text",
    0x2: "binary",
    0x8: "close",
    0x9: "ping",
    0xa: "pong",
};

function hex(value: number): string {
    return value.toString(16).padStart(2, "0");
}

function makeBytes(bytes: number[], active: Set<number>, consumed: number): VisualEntity[] {
    return bytes.map((value, index) => ({
        id: `byte-${index}`,
        type: "cell" as const,
        label: hex(value),
        value,
        state: (active.has(index) ? "comparing" : index < consumed ? "visited" : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index },
    }));
}

function range(start: number, end: number): number[] {
    return Array.from({ length: Math.max(0, end - start) }, (_, offset) => start + offset);
}

function readUint(bytes: number[], cursor: Cursor, length: number): number {
    let value = 0;
    for (let i = 0; i < length; i += 1) value = value * 256 + (bytes[cursor.pos + i] ?? 0);
    cursor.pos += length;
    return value;
}

function readUint64(bytes: number[], cursor: Cursor): number {
    let value = 0n;
    for (let i = 0; i < 8; i += 1) value = (value << 8n) | BigInt(bytes[cursor.pos + i] ?? 0);
    cursor.pos += 8;
    return Number(value);
}

function payloadText(bytes: number[]): string {
    let out = "";
    for (const byte of bytes) out += String.fromCharCode(byte & 0xff);
    return out;
}

function buildDefault(): number[] {
    const out: number[] = [];
    // Unmasked text frame "Hello".
    out.push(0x81, 0x05, ...Array.from("Hello", (char) => char.charCodeAt(0)));
    // Masked binary frame "Hi".
    const mask = [0x37, 0xfa, 0x21, 0x3d];
    const payload = [0x48, 0x69];
    out.push(0x82, 0x80 | payload.length, ...mask, ...payload.map((byte, i) => byte ^ (mask[i % 4] as number)));
    // Ping frame with a 16-bit extended length and a 126-byte payload.
    const extended = Array.from({ length: 126 }, (_, i) => 0x61 + (i % 26));
    out.push(0x89, 126, 0x00, 126, ...extended);
    return out;
}

/**
 * The WebSocket frame parsing generator.
 *
 * @param input `{ bytes }` – the raw frame stream.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { bytes?: number[] } | null) ?? {};
    const bytes = Array.isArray(task.bytes) ? task.bytes.map(Number) : buildDefault();
    const cursor: Cursor = { pos: 0 };
    const frames: ParsedFrame[] = [];
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        active: number[],
    ): VisualFrame => {
        const result: VisualFrame = {
            stepNumber: step,
            entities: makeBytes(bytes, new Set(active), cursor.pos),
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { cursor: cursor.pos, frames: frames as unknown as MetaValue },
        };
        step += 1;
        return result;
    };

    yield frame("Start at byte 0 with no buffered fragments.", 0, []);

    while (cursor.pos + 2 <= bytes.length) {
        const start = cursor.pos;
        const first = bytes[cursor.pos] as number;
        const second = bytes[cursor.pos + 1] as number;
        const fin = (first & 0x80) !== 0;
        const opcode = first & 0x0f;
        const masked = (second & 0x80) !== 0;
        let length = second & 0x7f;

        yield frame(
            `First byte 0x${hex(first)}: FIN ${fin ? 1 : 0}, opcode 0x${hex(opcode)} (${OPCODE_NAMES[opcode] ?? "reserved"}).`,
            1,
            [start],
        );
        cursor.pos += 1;

        yield frame(`Second byte 0x${hex(second)}: MASK ${masked ? 1 : 0}, length field ${length}.`, 2, [start + 1]);
        cursor.pos += 1;

        if (length === 126) {
            const lengthStart = cursor.pos;
            length = readUint(bytes, cursor, 2);
            yield frame(`16-bit extended length: ${length}.`, 3, range(lengthStart, cursor.pos));
        } else if (length === 127) {
            const lengthStart = cursor.pos;
            length = readUint64(bytes, cursor);
            yield frame(`64-bit extended length: ${length}.`, 3, range(lengthStart, cursor.pos));
        } else {
            yield frame(`Length ${length} fits in the 7-bit field; no extended length.`, 3, [start + 1]);
        }

        let maskKey: number[] = [];
        if (masked) {
            const maskStart = cursor.pos;
            maskKey = bytes.slice(maskStart, maskStart + 4);
            cursor.pos += 4;
            yield frame(`Masking key [${maskKey.map(hex).join(" ")}].`, 4, range(maskStart, cursor.pos));
        } else {
            yield frame("MASK is 0, so the payload is sent in the clear.", 4, [start + 1]);
        }

        const payloadStart = cursor.pos;
        const payload = bytes.slice(payloadStart, payloadStart + length);
        cursor.pos += length;
        if (masked) {
            for (let i = 0; i < payload.length; i += 1) {
                payload[i] = (payload[i] as number) ^ (maskKey[i % 4] ?? 0);
            }
        }
        yield frame(`Unmask and collect ${payload.length} payload byte(s).`, 5, range(payloadStart, cursor.pos));

        const parsed: ParsedFrame = {
            fin,
            opcode,
            opcodeName: OPCODE_NAMES[opcode] ?? "reserved",
            masked,
            length,
            payload: payloadText(payload),
        };
        frames.push(parsed);
        yield frame(
            `Frame ${frames.length}: ${parsed.opcodeName}, FIN ${fin ? 1 : 0}, ${length} payload byte(s).`,
            6,
            [],
        );
        yield frame("Advance past the frame and continue.", 7, []);
    }

    yield frame(`Parsed ${frames.length} frame(s) from ${bytes.length} byte(s).`, 7, []);
}

/** The WebSocket Frame Parsing module, registered with the engine. */
const module: AlgorithmModule = {
    id: "websocket-frame-parsing",
    name: "WebSocket Frame Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(f)" },
    defaultInput: { bytes: buildDefault() },
    visualType: "grid",
    run,
    pseudocode: [
        "start at byte 0 with no buffered fragments",
        "read the first byte: FIN, reserved bits, and opcode",
        "read the second byte: MASK flag and 7-bit length",
        "if the length is 126 or 127, read the 16- or 64-bit extended length",
        "if MASK is set, read the 4-byte masking key",
        "unmask and collect the payload bytes",
        "emit the frame with its opcode, FIN flag, and payload",
        "advance past the frame and repeat for the next one",
    ],
    education: {
        intuition:
            "WebSocket framing is length-prefixed: two header bytes announce what kind of frame follows and how many payload bytes it has, with an escape value for longer lengths. Masking exists so that intermediaries cannot mistake client payload bytes for protocol data; unmasking is just an XOR with a repeating four-byte key.",
        invariants: [
            "The cursor always points at the first byte not yet consumed by a completed frame.",
            "The payload length is fully known before any payload byte is read.",
            "Unmasking twice with the same key restores the original payload.",
        ],
        correctness:
            "Each iteration reads the two fixed header bytes, resolves the extended length if present, consumes the mask key when MASK is set, and then reads exactly the announced number of payload bytes. Since every field is length-determined, the cursor advances by exactly one frame per iteration and never enters the payload by mistake. The loop ends when fewer than two header bytes remain.",
        complexityRationale:
            "Every byte belongs to exactly one header field, length field, mask, or payload and is read once, so time is linear. One record per frame is stored, giving O(f) space for f frames.",
        uses: [
            "Implementing WebSocket servers and clients",
            "Debugging realtime browser traffic",
            "Building protocol gateways and proxies",
        ],
        references: [
            "Fette and Melnikov, RFC 6455: The WebSocket Protocol, 2011",
            "Grigorik, High Performance Browser Networking, Chapter 17",
        ],
        workedExample:
            "The bytes `81 05 48 65 6c 6c 6f` decode to FIN 1, opcode 1 (text), MASK 0, length 5, payload \"Hello\". The bytes `82 82 37 fa 21 3d 7f 93` are a masked binary frame: the mask is `37 fa 21 3d` and XORing the payload `7f 93` gives \"Hi\".",
    },
};

export default module;
