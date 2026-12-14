/**
 * gzip-member-format.ts - gzip Member Container Parsing (RFC 1952)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A gzip member is a ten-byte header, optional fields, deflate-compressed
 * data, and an eight-byte trailer:
 *
 *     1F 8B 08 FLG MTIME(4) XFL OS [FEXTRA] [FNAME] [FCOMMENT] [FHCRC]
 *     deflate data
 *     CRC32(4) ISIZE(4)
 *
 * The flag bits say which optional fields are present. FEXTRA is a two-byte
 * length followed by that many bytes, FNAME and FCOMMENT are zero-terminated
 * strings, and FHCRC is a two-byte header checksum. This module parses the
 * header and trailer and locates the compressed payload.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - the header is scanned once
 *   Space: O(n) - the byte display and the decoded header fields
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every byte is a bar labeled with its hexadecimal value.
 *   - Header bytes are YELLOW (comparing), compressed data BLUE (active), and
 *     the trailer GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_NAME = "hello.txt";
const DEFAULT_BYTES: number[] = [
    0x1f, 0x8b, 0x08, 0x08,
    0, 0, 0, 0,
    0, 0xff,
    ...[...DEFAULT_NAME].map((char) => char.charCodeAt(0)), 0,
    0x03, 0x00,
    0, 0, 0, 0,
    0, 0, 0, 0,
];

const FLAG_HCRC = 0x02;
const FLAG_EXTRA = 0x04;
const FLAG_NAME = 0x08;
const FLAG_COMMENT = 0x10;

function readU16LE(bytes: number[], at: number): number {
    return ((bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8)) >>> 0;
}

function readU32LE(bytes: number[], at: number): number {
    return (
        ((bytes[at] ?? 0) |
            ((bytes[at + 1] ?? 0) << 8) |
            ((bytes[at + 2] ?? 0) << 16) |
            ((bytes[at + 3] ?? 0) << 24)) >>> 0
    );
}

function decodeAscii(bytes: number[]): string {
    return bytes.map((byte) => String.fromCharCode(byte)).join("");
}

function makeBars(bytes: number[], states: Map<number, EntityState>): VisualEntity[] {
    return bytes.map((value, index) => ({
        id: `byte-${index}`,
        type: "bar" as const,
        label: value.toString(16).padStart(2, "0"),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { bytes?: number[] } | null) ?? {};
    const bytes = Array.isArray(task.bytes) && task.bytes.length > 0
        ? task.bytes.map((value) => Number(value) & 0xff)
        : DEFAULT_BYTES;

    let step = 0;
    const fields: Record<string, MetaValue> = {};
    const frame = (
        description: string,
        codeLineNumber: number,
        start: number,
        end: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const states = new Map<number, EntityState>();
        for (let i = 0; i < bytes.length; i += 1) {
            if (i < start) states.set(i, "comparing");
            else if (i >= start && i < end) states.set(i, "active");
        }
        return {
            stepNumber: step,
            entities: makeBars(bytes, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { ...fields, ...extra },
        };
    };

    const id1 = bytes[0] ?? 0;
    const id2 = bytes[1] ?? 0;
    const method = bytes[2] ?? 0;
    fields["id1"] = id1;
    fields["id2"] = id2;
    fields["method"] = method;
    yield frame(`Check magic ${id1.toString(16)} ${id2.toString(16)} and method ${method}.`, 0, 0, 3);
    step += 1;

    const flags = bytes[3] ?? 0;
    const mtime = readU32LE(bytes, 4);
    const xfl = bytes[8] ?? 0;
    const os = bytes[9] ?? 0;
    fields["flags"] = flags;
    fields["mtime"] = mtime;
    fields["xfl"] = xfl;
    fields["os"] = os;
    yield frame(
        `Read flags 0x${flags.toString(16)}, modification time ${mtime}, extra flags ${xfl}, OS ${os}.`,
        1,
        3,
        10,
    );
    step += 1;

    let cursor = 10;
    if ((flags & FLAG_EXTRA) !== 0) {
        const length = readU16LE(bytes, cursor);
        fields["extraLength"] = length;
        yield frame(`Skip the ${length}-byte extra field.`, 2, cursor, cursor + 2 + length);
        step += 1;
        cursor += 2 + length;
    }
    if ((flags & FLAG_NAME) !== 0) {
        const start = cursor;
        while (cursor < bytes.length && (bytes[cursor] ?? 0) !== 0) cursor += 1;
        const name = decodeAscii(bytes.slice(start, cursor));
        fields["name"] = name;
        yield frame(`Skip the zero-terminated file name "${name}".`, 2, start, Math.min(bytes.length, cursor + 1));
        step += 1;
        cursor += 1;
    }
    if ((flags & FLAG_COMMENT) !== 0) {
        const start = cursor;
        while (cursor < bytes.length && (bytes[cursor] ?? 0) !== 0) cursor += 1;
        const comment = decodeAscii(bytes.slice(start, cursor));
        fields["comment"] = comment;
        yield frame(`Skip the zero-terminated comment "${comment}".`, 2, start, Math.min(bytes.length, cursor + 1));
        step += 1;
        cursor += 1;
    }
    if ((flags & FLAG_HCRC) !== 0) {
        yield frame(`Skip the two-byte header checksum.`, 2, cursor, cursor + 2);
        step += 1;
        cursor += 2;
    }
    fields["headerLength"] = cursor;

    const trailerStart = Math.max(cursor, bytes.length - 8);
    const compressedLength = Math.max(0, trailerStart - cursor);
    fields["compressedLength"] = compressedLength;
    yield frame(`The deflate data runs from offset ${cursor} to ${trailerStart} (${compressedLength} bytes).`, 3, cursor, trailerStart);
    step += 1;

    const crc32 = readU32LE(bytes, trailerStart);
    fields["crc32"] = crc32;
    yield frame(`Read the stored CRC32 ${crc32.toString(16)}.`, 4, trailerStart, trailerStart + 4);
    step += 1;

    const isize = readU32LE(bytes, trailerStart + 4);
    fields["isize"] = isize;
    yield frame(`Read the stored ISIZE ${isize} (uncompressed size modulo 2^32).`, 5, trailerStart + 4, trailerStart + 8);
    step += 1;

    yield frame(`Done: gzip member with ${compressedLength} compressed byte(s) and ${isize} uncompressed byte(s).`, 6, 0, bytes.length);
}

const module: AlgorithmModule = {
    id: "gzip-member-format",
    name: "gzip Member Format",
    category: "information-theory",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { bytes: DEFAULT_BYTES },
    visualType: "array",
    run,
    pseudocode: [
        "check the two magic bytes and the compression method",
        "read the flags, modification time, extra flags, and OS byte",
        "skip the extra field, name, comment, and header checksum indicated by the flags",
        "locate the deflate data before the final eight bytes",
        "read the stored CRC32",
        "read the stored ISIZE",
        "report the header fields, payload length, and trailer",
    ],
    education: {
        intuition:
            "gzip wraps a raw deflate stream in a small container so tools can recognize the file and verify it. The header is self-describing through flag bits, and because every optional field is length-prefixed or zero-terminated, a parser can find the compressed data without decompressing anything. The trailer repeats the checksum and the original size for integrity checking.",
        invariants: [
            "The first two bytes are 1F 8B and the method is 8 for deflate.",
            "Every optional header field is skipped exactly, using its length or terminator.",
            "The compressed data ends exactly eight bytes before the end of the member.",
            "ISIZE is the uncompressed size modulo 2^32.",
        ],
        correctness:
            "Each flag bit selects one optional field, and each field is consumed by its own rule: a two-byte length plus payload for FEXTRA, a zero-terminated string for FNAME and FCOMMENT, and two bytes for FHCRC. Because those lengths are read from the file, the cursor after the header is exactly the start of the deflate stream. The last eight bytes are always the trailer, so the payload length is the distance between the two, and the stored CRC32 and ISIZE are read little-endian as RFC 1952 specifies.",
        complexityRationale:
            "Only the header and the trailer are scanned; the compressed payload is located by arithmetic on the cursor rather than read byte by byte. The scan is therefore linear in the header size, and the byte display is O(n).",
        uses: [
            "Inspecting archive metadata without decompressing",
            "Teaching container formats that wrap a compression stream",
            "Validating uploaded gzip files before decoding",
        ],
        references: [
            "Deutsch, RFC 1952: GZIP file format specification version 4.3, 1996",
            "Deutsch, RFC 1951: DEFLATE Compressed Data Format Specification, 1996",
        ],
        workedExample:
            "For the sample 1F 8B 08 08 00 00 00 00 00 FF followed by hello.txt and a zero byte, the flags are 08 so only FNAME is present. The header ends after the name, the two deflate bytes 03 00 follow, and the trailer stores CRC32 zero and ISIZE zero for an empty uncompressed stream.",
    },
};

export default module;
