/**
 * protobuf-wire-format.ts - Decode Protocol Buffers wire-format fields.
 *
 * A protobuf message is a sequence of fields, each introduced by a base-128
 * varint key. The key packs the field number in the high bits and the wire type
 * in the low three bits. The wire type then says how to read the payload:
 *   0  varint          (integers, booleans, enums)
 *   1  fixed 64-bit    (eight little-endian bytes)
 *   2  length-delimited (a varint length followed by that many bytes)
 *   5  fixed 32-bit    (four little-endian bytes)
 * Groups (wire types 3 and 4) are rejected. Malformed or truncated input is
 * reported at the offending byte instead of throwing.
 *
 *   Time:  O(n) for n bytes
 *   Space: O(fields)
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface Varint {
    value: number;
    next: number;
    error?: string;
}

function readVarint(bytes: number[], start: number): Varint {
    let value = 0;
    let shift = 0;
    let pos = start;
    while (pos < bytes.length) {
        const byte = bytes[pos] as number;
        pos += 1;
        value += (byte & 0x7f) * Math.pow(2, shift);
        if ((byte & 0x80) === 0) return { value, next: pos };
        shift += 7;
        // shortcut: values are accumulated as doubles, exact only below 2^53
        if (shift > 63) return { value, next: pos, error: "varint is longer than 10 bytes" };
    }
    return { value, next: pos, error: "truncated varint" };
}

function parseHex(hex: string): { bytes: number[]; valid: boolean } {
    const clean = hex.replace(/\s+/g, "");
    if (clean.length % 2 !== 0 || /[^0-9a-fA-F]/.test(clean)) return { bytes: [], valid: false };
    const bytes: number[] = [];
    for (let i = 0; i < clean.length; i += 2) bytes.push(parseInt(clean.slice(i, i + 2), 16));
    return { bytes, valid: true };
}

interface Event {
    line: number;
    description: string;
    start: number;
    end: number;
    extra: Record<string, MetaValue>;
}

interface FieldRecord {
    field: number;
    wire: number;
    value?: number;
    length?: number;
    text?: string;
    hex?: string;
}

const WIRE_NAMES: Record<number, string> = {
    0: "varint",
    1: "fixed 64-bit",
    2: "length-delimited",
    5: "fixed 32-bit",
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { hex?: string } | null) ?? {};
    const hex = typeof task.hex === "string" ? task.hex : "089601120568656C6C6F1DEFBEADDE";
    const { bytes, valid: hexValid } = parseHex(hex);

    const events: Event[] = [];
    const fields: FieldRecord[] = [];
    let pos = 0;
    let errorAt = -1;
    let errorMessage = "";

    const snapshot = (): Record<string, MetaValue> => ({
        fields: fields.map((field) => ({ ...field })),
        fieldCount: fields.length,
        bytesConsumed: pos,
        valid: errorAt < 0 && hexValid,
        errorAt,
    });
    const emit = (
        line: number,
        description: string,
        start: number,
        end: number,
        extra: Record<string, MetaValue> = {},
    ): void => {
        events.push({ line, description, start, end, extra: { ...snapshot(), ...extra } });
    };
    const fail = (line: number, at: number, message: string): void => {
        if (errorAt < 0) {
            errorAt = at;
            errorMessage = message;
        }
        emit(line, `Error at byte ${at}: ${message}.`, at, Math.min(at + 1, bytes.length));
    };

    emit(0, `Decode ${bytes.length} bytes of a protobuf message.`, 0, 0);
    if (!hexValid) fail(0, 0, "input is not an even-length hexadecimal string");

    while (pos < bytes.length && errorAt < 0) {
        const tagStart = pos;
        const tag = readVarint(bytes, pos);
        if (tag.error) {
            fail(6, tagStart, tag.error);
            break;
        }
        pos = tag.next;
        emit(1, `Key varint ${tag.value} (${pos - tagStart} bytes).`, tagStart, pos);

        const field = Math.floor(tag.value / 8);
        const wire = tag.value % 8;
        emit(
            2,
            `Field ${field}, wire type ${wire} (${WIRE_NAMES[wire] ?? "unsupported"}).`,
            tagStart,
            pos,
        );

        if (field === 0) {
            fail(6, tagStart, "field number 0 is reserved");
            break;
        }

        if (wire === 0) {
            const start = pos;
            const value = readVarint(bytes, pos);
            if (value.error) {
                fail(6, start, value.error);
                break;
            }
            pos = value.next;
            fields.push({ field, wire, value: value.value });
            emit(3, `Varint value ${value.value}.`, start, pos);
        } else if (wire === 1 || wire === 5) {
            const size = wire === 1 ? 8 : 4;
            const start = pos;
            if (pos + size > bytes.length) {
                fail(6, start, `need ${size} fixed bytes but only ${bytes.length - start} remain`);
                break;
            }
            let value = 0;
            for (let i = size - 1; i >= 0; i -= 1) value = value * 256 + (bytes[pos + i] as number);
            pos += size;
            fields.push({ field, wire, value });
            emit(4, `Fixed ${size * 8}-bit little-endian value ${value}.`, start, pos);
        } else if (wire === 2) {
            const lengthStart = pos;
            const length = readVarint(bytes, pos);
            if (length.error) {
                fail(6, lengthStart, length.error);
                break;
            }
            pos = length.next;
            emit(5, `Length-delimited payload of ${length.value} bytes.`, lengthStart, pos);
            const start = pos;
            if (pos + length.value > bytes.length) {
                fail(
                    6,
                    start,
                    `length ${length.value} overruns the ${bytes.length - start} remaining bytes`,
                );
                break;
            }
            const payload = bytes.slice(pos, pos + length.value);
            pos += length.value;
            const payloadHex = payload
                .map((byte) => byte.toString(16).padStart(2, "0").toUpperCase())
                .join("");
            const text = new TextDecoder("utf-8", { fatal: false }).decode(new Uint8Array(payload));
            fields.push({ field, wire, length: length.value, text, hex: payloadHex });
            emit(5, `Payload "${text}" (hex ${payloadHex || "empty"}).`, start, pos);
        } else {
            fail(6, tagStart, `wire type ${wire} (group) is not supported`);
            break;
        }
    }

    emit(
        6,
        errorAt < 0
            ? "Reached the end of the message with no malformed field."
            : `Stopped at byte ${errorAt}: ${errorMessage}.`,
        pos,
        pos,
    );

    emit(
        7,
        errorAt < 0
            ? `Done: ${fields.length} field${fields.length === 1 ? "" : "s"} decoded from ${pos} bytes.`
            : `Decoding stopped after ${fields.length} field${fields.length === 1 ? "" : "s"}.`,
        0,
        bytes.length,
    );

    const display = hex.replace(/\s+/g, "").toUpperCase();
    const view = (start: number, end: number): VisualEntity[] =>
        makeCharacters(display).map((char) => {
            const index = Number(char.metadata["index"]);
            let state: EntityState = "idle";
            if (index >= start * 2 && index < end * 2) state = "comparing";
            else if (index < end * 2) state = "sorted";
            return { ...char, state };
        });

    let step = 0;
    for (const event of events) {
        yield {
            stepNumber: step++,
            entities: view(event.start, event.end),
            edges: [],
            description: event.description,
            codeLineNumber: event.line,
            layout: "text",
            meta: event.extra,
        };
    }
}

const module: AlgorithmModule = {
    id: "protobuf-wire-format",
    name: "Protocol Buffers Wire Format",
    category: "string",
    complexity: { time: "O(n)", space: "O(fields)" },
    defaultInput: { hex: "089601120568656C6C6F1DEFBEADDE" },
    visualType: "text",
    run,
    pseudocode: [
        "position <- 0; fields <- []",
        "read a base-128 varint for the field key",
        "field <- key >> 3; wire <- key & 7",
        "if wire is 0: read a varint value",
        "if wire is 1 or 5: read 8 or 4 fixed bytes",
        "if wire is 2: read a length, then that many bytes",
        "reject field 0, groups (wire 3 or 4), and truncated input",
        "return the fields when the message is exhausted",
    ],
    education: {
        intuition:
            "Protocol Buffers do not send field names, only numbers. Every field starts with a varint key that encodes both the field number and how the payload is shaped, so a decoder can skip unknown fields without knowing the schema. Varints store small numbers in one byte and larger ones in more bytes, seven bits at a time, with the high bit meaning continue.",
        invariants: [
            "The position advances by exactly the bytes consumed by each key and payload, never backward.",
            "The field number is key >> 3 and the wire type is key & 7.",
            "A length-delimited payload is accepted only when its declared length fits in the remaining bytes.",
            "Every successful read leaves the position at the start of the next field.",
        ],
        correctness:
            "Each field is decoded according to its wire type, which is exactly the layout the encoder used. Varints are little-endian base-128 numbers, fixed-width fields are little-endian two's-complement words, and length-delimited fields carry their own size. Because the loop consumes whole fields and stops at the end of input or at the first impossible read, an accepted message is exactly a well-formed sequence of fields.",
        complexityRationale:
            "Every byte belongs to at most one key or payload, so the scan is linear in the input size. The decoded field list, and therefore the space, grows with the number of fields.",
        uses: [
            "Inspecting gRPC and protobuf messages without a schema",
            "Writing protocol decoders and network dissectors",
            "Teaching tag-length-value framing in systems courses",
            "Debugging serialized configuration and telemetry",
        ],
        references: [
            "Protocol Buffers Language Guide, Encoding section, Google",
            "RFC 8949, Concise Binary Object Representation, for a related TLV design",
        ],
        workedExample:
            "For hex 08 96 01, the key 0x08 is field 1 wire 0. The varint 96 01 is 0x16 + 0x01*128 = 150. The next key 0x12 is field 2 wire 2, the length 05 is followed by hello, and 1D EF BE AD DE is field 3 wire 5 with little-endian value 0xDEADBEEF.",
    },
};

export default module;
