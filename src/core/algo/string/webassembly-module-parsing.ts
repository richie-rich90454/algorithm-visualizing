/**
 * webassembly-module-parsing.ts - Walk the binary structure of a WebAssembly module.
 *
 * A WebAssembly module is a magic number, a version word, and a sequence of
 * sections. Each section starts with an id byte and an unsigned LEB128 size,
 * followed by that many payload bytes. The custom section (id 0) begins its
 * payload with a LEB128 name length and a UTF-8 name.
 *
 * Time:  O(n)
 * Space: O(n)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const MAGIC = [0x00, 0x61, 0x73, 0x6d];

/** Decode a hex string into bytes, or return null when it is malformed. */
function hexToBytes(text: string): number[] | null {
    const clean = text.replace(/\s+/g, "");
    if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) {
        return null;
    }
    const out: number[] = [];
    for (let i = 0; i < clean.length; i += 2) {
        out.push(Number.parseInt(clean.slice(i, i + 2), 16));
    }
    return out;
}

/** Read an unsigned LEB128 integer, advancing the shared cursor. */
function readUleb(bytes: number[], cursor: { value: number }): number {
    let result = 0;
    let shift = 0;
    while (cursor.value < bytes.length && shift <= 35) {
        const byte = bytes[cursor.value] as number;
        cursor.value += 1;
        result += (byte & 0x7f) * 2 ** shift;
        if ((byte & 0x80) === 0) {
            break;
        }
        shift += 7;
    }
    return result;
}

/** ASCII rendering of a byte range, with dots for non-printable bytes. */
function ascii(bytes: number[], start: number, end: number): string {
    let out = "";
    for (let i = start; i < end && i < bytes.length; i += 1) {
        const byte = bytes[i] as number;
        out += byte >= 32 && byte < 127 ? String.fromCharCode(byte) : ".";
    }
    return out;
}

/** The WebAssembly module parser generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { hex?: string } | null) ?? {};
    const raw = typeof task.hex === "string" ? task.hex : "0061736d010000000003026869";
    const bytes = hexToBytes(raw);
    let offset = 0;
    let step = 0;
    const sections: Array<{ id: number; size: number; name: string }> = [];

    const frame = (
        codeLineNumber: number,
        description: string,
        extra: VisualFrame["meta"] = {},
        final = false,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: (bytes ?? []).map((byte, index): VisualEntity => {
            const state: EntityState = final
                ? "sorted"
                : index < offset
                  ? "visited"
                  : index === offset
                    ? "comparing"
                    : "unvisited";
            return {
                id: `byte-${index}`,
                type: "cell",
                label: byte.toString(16).padStart(2, "0"),
                value: byte,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index, row: 0, col: index },
            };
        }),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            offset,
            sectionCount: sections.length,
            sections: sections.map((s) => ({ id: s.id, size: s.size, name: s.name })),
            ...extra,
        },
    });

    if (!bytes || bytes.length === 0) {
        yield frame(0, "The hex input is empty or malformed, so there is no module to read.");
        return;
    }

    const magicOk = MAGIC.every((value, index) => bytes[index] === value);
    offset = Math.min(4, bytes.length);
    yield frame(0, magicOk ? "Magic number \\0asm recognized." : "Magic number missing or wrong.", {
        magicOk,
    });

    const version =
        bytes.length >= 8
            ? ((bytes[4] as number) |
              ((bytes[5] as number) << 8) |
              ((bytes[6] as number) << 16) |
              ((bytes[7] as number) << 24)) >>>
              0
            : 0;
    offset = Math.min(8, bytes.length);
    yield frame(1, `Version word is ${version}; WebAssembly 1 modules use 1.`, { version });

    while (offset < bytes.length) {
        const id = bytes[offset] as number;
        offset += 1;
        yield frame(2, `Read section id ${id}.`, { sectionId: id });

        const cursor = { value: offset };
        const size = readUleb(bytes, cursor);
        offset = cursor.value;
        yield frame(3, `Section payload size is ${size} byte(s) after LEB128 decoding.`, {
            sectionId: id,
            sectionSize: size,
        });

        const payloadStart = offset;
        let name = "";
        if (id === 0) {
            const nameCursor = { value: offset };
            const nameLength = readUleb(bytes, nameCursor);
            const nameStart = nameCursor.value;
            const nameEnd = Math.min(bytes.length, nameStart + nameLength);
            name = ascii(bytes, nameStart, nameEnd);
            offset = nameEnd;
            yield frame(4, `Custom section name is "${name}" (${nameLength} byte(s)).`, {
                sectionId: id,
                sectionName: name,
            });
        }

        sections.push({ id, size, name });
        offset = Math.min(bytes.length, payloadStart + size);
        yield frame(5, `Record section ${id} and skip to payload end at byte ${offset}.`, {
            sectionId: id,
            sectionSize: size,
            sectionName: name,
        });
    }

    yield frame(6, `Done: parsed ${sections.length} section(s) from ${bytes.length} byte(s).`, {}, true);
}

/** The WebAssembly module parser. */
const module: AlgorithmModule = {
    id: "webassembly-module-parsing",
    name: "WebAssembly Module Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { hex: "0061736d010000000003026869" },
    visualType: "grid",
    run,
    pseudocode: [
        "decode the hex bytes and check the magic number",
        "check the version word",
        "read the next section id",
        "read the section size as an unsigned LEB128",
        "for a custom section, read the name length and name",
        "skip to the end of the section payload",
        "repeat until the bytes run out, then report the sections",
    ],
    education: {
        intuition:
            "A WebAssembly module is a self-describing byte stream. The first eight bytes identify the format, and the rest is a list of sections, each tagged with an id and a length so a reader can skip the ones it does not understand. Variable-length integers keep small sizes to a single byte, and the custom section carries a name for tooling metadata.",
        invariants: [
            "The offset always points at the first byte not yet consumed.",
            "Every recorded section lies entirely inside the byte array.",
            "Decoding a LEB128 value consumes bytes only while the continuation bit is set.",
        ],
        correctness:
            "The magic and version checks validate the header. For each section the parser reads the id, decodes the length with LEB128, optionally reads the custom name, then jumps exactly to the payload end, so sections are visited once and in order. Because the offset strictly increases whenever a section header is present, the loop terminates at the end of the bytes.",
        complexityRationale:
            "Each byte is read a constant number of times, so the work is linear. The frame entities mirror the byte array, and the section table holds one entry per section, giving O(n) space.",
        uses: [
            "Validating and inspecting compiled WebAssembly binaries",
            "Building tooling that strips or injects custom sections",
            "Teaching binary format design and LEB128 decoding",
        ],
        references: [
            "Haas et al., Bringing the Web up to Speed with WebAssembly, 2017",
            "W3C, WebAssembly Core Specification, binary format chapter",
        ],
        workedExample:
            "The default hex 0061736d010000000003026869 starts with the magic 00 61 73 6d and version 1. The next byte 00 marks a custom section, 03 is its payload size, 02 is the name length, and 68 69 spells hi, so the module contains one custom section named hi.",
    },
};

export default module;
