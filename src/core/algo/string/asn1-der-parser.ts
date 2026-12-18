/**
 * asn1-der-parser.ts - ASN.1 DER tag-length-value parser.
 *
 * DER encodes every value as a tag byte, a length, and the value bytes. A
 * constructed value (tag bit 0x20 set) holds further elements inside its value
 * range, so the parser is recursive: read the header, then either descend or
 * copy the primitive payload. Truncated headers and lengths that overrun the
 * input are reported at the first bad byte instead of throwing.
 *
 *   Time:  O(n) for n input bytes
 *   Space: O(n) for the parsed nodes and frames
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";

type Task = { hex?: string };

const DEFAULT_HEX = "300C02012A04036162630C026869";

/** Deepest constructed nesting the recursive reader will enter. */
const MAX_DEPTH = 32;

interface Node {
    start: number;
    headerEnd: number;
    end: number;
    tag: number;
    length: number;
    depth: number;
    constructed: boolean;
    children: Node[];
}

interface Event {
    line: number;
    description: string;
    start: number;
    end: number;
    offset: number;
    depth: number;
    tag: number;
    length: number;
    nodeCount: number;
    error: boolean;
}

const TAG_NAMES: Record<number, string> = {
    0x01: "BOOLEAN",
    0x02: "INTEGER",
    0x03: "BIT STRING",
    0x04: "OCTET STRING",
    0x05: "NULL",
    0x06: "OBJECT IDENTIFIER",
    0x0c: "UTF8String",
    0x13: "PrintableString",
    0x16: "IA5String",
    0x30: "SEQUENCE",
    0x31: "SET",
};

function tagName(tag: number): string {
    return TAG_NAMES[tag] ?? `TAG 0x${tag.toString(16).toUpperCase().padStart(2, "0")}`;
}

function parseHex(hex: string): { bytes: number[]; errorAt: number } {
    const clean = hex.replace(/\s+/g, "");
    if (clean.length % 2 !== 0 || /[^0-9a-fA-F]/.test(clean)) {
        return { bytes: [], errorAt: 0 };
    }
    const bytes: number[] = [];
    for (let i = 0; i < clean.length; i += 2) bytes.push(parseInt(clean.slice(i, i + 2), 16));
    return { bytes, errorAt: -1 };
}

function parse(bytes: number[]): { events: Event[]; nodes: Node[]; errorAt: number } {
    const events: Event[] = [];
    const nodes: Node[] = [];
    let pos = 0;
    let errorAt = -1;

    const record = (event: Omit<Event, "nodeCount">): void => {
        events.push({ ...event, nodeCount: nodes.length });
    };

    const fail = (
        offset: number,
        depth: number,
        tag: number,
        length: number,
        message: string,
    ): void => {
        if (errorAt < 0) errorAt = offset;
        record({
            line: 3,
            description: message,
            start: offset,
            end: Math.min(offset + 1, bytes.length),
            offset,
            depth,
            tag,
            length,
            error: true,
        });
    };

    const readNode = (depth: number): Node | null => {
        if (depth > MAX_DEPTH) {
            fail(pos, depth, 0, 0, `Nesting is deeper than ${MAX_DEPTH} levels, so parsing stops.`);
            return null;
        }
        if (pos >= bytes.length) {
            fail(pos, depth, 0, 0, "Unexpected end of input where a tag byte was expected.");
            return null;
        }
        const start = pos;
        const tag = bytes[pos] as number;
        pos += 1;
        const constructed = (tag & 0x20) !== 0;

        if ((tag & 0x1f) === 0x1f) {
            while (pos < bytes.length && ((bytes[pos] as number) & 0x80) !== 0) pos += 1;
            if (pos >= bytes.length) {
                fail(pos, depth, tag, 0, "High-tag-number form runs past the input.");
                return null;
            }
            pos += 1;
        }

        record({
            line: 1,
            description: `Read tag 0x${tag.toString(16).toUpperCase().padStart(2, "0")} (${tagName(tag)})${constructed ? ", constructed" : ", primitive"}.`,
            start,
            end: pos,
            offset: start,
            depth,
            tag,
            length: -1,
            error: false,
        });

        if (pos >= bytes.length) {
            fail(pos, depth, tag, 0, "Missing length byte after the tag.");
            return null;
        }
        const lengthStart = pos;
        const first = bytes[pos] as number;
        pos += 1;
        let length = 0;
        if (first < 0x80) {
            length = first;
        } else if (first === 0x80) {
            fail(lengthStart, depth, tag, 0, "Indefinite length is not allowed in DER.");
            return null;
        } else {
            const count = first & 0x7f;
            if (count > 4 || lengthStart + 1 + count > bytes.length) {
                fail(lengthStart, depth, tag, 0, "Long-form length runs past the input.");
                return null;
            }
            for (let i = 0; i < count; i += 1) length = length * 256 + (bytes[pos + i] as number);
            pos += count;
        }
        const headerEnd = pos;

        record({
            line: 2,
            description: `Read length ${length} using ${pos - lengthStart} byte(s).`,
            start: lengthStart,
            end: pos,
            offset: lengthStart,
            depth,
            tag,
            length,
            error: false,
        });

        if (headerEnd + length > bytes.length) {
            fail(
                headerEnd,
                depth,
                tag,
                length,
                `Value of length ${length} overruns the ${bytes.length}-byte input.`,
            );
            return null;
        }

        record({
            line: 3,
            description: `The ${length}-byte value fits inside the input.`,
            start: headerEnd,
            end: headerEnd + length,
            offset: headerEnd,
            depth,
            tag,
            length,
            error: false,
        });

        const node: Node = {
            start,
            headerEnd,
            end: headerEnd + length,
            tag,
            length,
            depth,
            constructed,
            children: [],
        };
        nodes.push(node);

        if (constructed) {
            record({
                line: 4,
                description: `Enter the ${length}-byte value of ${tagName(tag)} and parse its children.`,
                start: headerEnd,
                end: headerEnd + length,
                offset: headerEnd,
                depth,
                tag,
                length,
                error: false,
            });
            while (pos < headerEnd + length) {
                const child = readNode(depth + 1);
                if (child === null) return node;
                node.children.push(child);
            }
            if (pos !== headerEnd + length) {
                fail(pos, depth, tag, length, "Children do not fill the declared length exactly.");
                return node;
            }
        } else {
            record({
                line: 5,
                description: `Record ${length} primitive byte(s) of ${tagName(tag)}.`,
                start: headerEnd,
                end: headerEnd + length,
                offset: headerEnd,
                depth,
                tag,
                length,
                error: false,
            });
            pos = headerEnd + length;
        }

        record({
            line: 6,
            description: `Finish ${tagName(tag)} spanning bytes ${start} to ${headerEnd + length - 1}.`,
            start,
            end: headerEnd + length,
            offset: start,
            depth,
            tag,
            length,
            error: false,
        });
        return node;
    };

    while (pos < bytes.length) {
        const node = readNode(0);
        if (node === null || errorAt >= 0) break;
    }
    if (pos !== bytes.length && errorAt < 0) {
        fail(pos, 0, 0, 0, "Trailing bytes remain after the last element.");
    }
    return { events, nodes, errorAt };
}

function structureOf(node: Node): MetaValue {
    const name = tagName(node.tag);
    if (!node.constructed) return name;
    return { [name]: node.children.map(structureOf) };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const hex = typeof task.hex === "string" ? task.hex.slice(0, 2048) : DEFAULT_HEX;
    const { bytes, errorAt: hexError } = parseHex(hex);
    const outcome = hexError < 0 ? parse(bytes) : { events: [], nodes: [], errorAt: hexError };

    let step = 0;
    const frame = (
        start: number,
        end: number,
        offset: number,
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
        error = false,
    ): VisualFrame => {
        const entities: VisualFrame["entities"] = bytes.map((byte, index) => {
            const state: EntityState =
                error && index === offset
                    ? "error"
                    : index >= start && index < end
                      ? "comparing"
                      : index < offset
                        ? "visited"
                        : "idle";
            return {
                id: `cell-0-${index}`,
                type: "cell",
                label: byte.toString(16).toUpperCase().padStart(2, "0"),
                value: byte,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index },
            };
        });
        const result: VisualFrame = {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { byteCount: bytes.length, offset, ...extra },
        };
        step += 1;
        return result;
    };

    yield frame(0, 0, 0, `Read ${bytes.length} byte(s) from the hex input.`, 0, {
        valid: hexError < 0,
    });

    for (const event of outcome.events) {
        yield frame(
            event.start,
            event.end,
            event.offset,
            event.description,
            event.line,
            {
                depth: event.depth,
                tag: event.tag,
                length: event.length,
                nodeCount: event.nodeCount,
                errorAt: outcome.errorAt,
            },
            event.error,
        );
    }

    const roots = outcome.nodes.filter((node) => node.depth === 0);
    yield frame(
        0,
        bytes.length,
        bytes.length,
        outcome.errorAt < 0
            ? `Done: parsed ${outcome.nodes.length} element(s) in ${roots.length} top-level value(s).`
            : `Done with an error at byte ${outcome.errorAt}.`,
        7,
        {
            nodeCount: outcome.nodes.length,
            errorAt: outcome.errorAt,
            structure: roots.map(structureOf),
            valid: outcome.errorAt < 0,
        },
    );
}

const module: AlgorithmModule = {
    id: "asn1-der-parser",
    name: "ASN.1 DER Parser",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { hex: DEFAULT_HEX },
    visualType: "grid",
    run,
    pseudocode: [
        "read the hex byte string and set position 0",
        "read the tag byte; bit 0x20 marks a constructed value",
        "read the length: short form, or long form with that many bytes",
        "check that the value fits inside the input",
        "if constructed, parse children inside the value range",
        "otherwise record the primitive value bytes",
        "advance past the element and record its span",
        "done: report the element tree and any error position",
    ],
    education: {
        intuition:
            "DER is a self-describing binary format: one tag byte says what a value is, a length says how many bytes follow, and the value bytes are either data or a nested sequence of elements. Parsing is therefore a small recursive reader that trusts nothing until the length has been checked against the remaining input.",
        invariants: [
            "Every parsed node lies completely inside the input and its children lie inside its value range.",
            "The parser position always sits just past the last consumed byte.",
            "The first error position is recorded once and never overwritten.",
        ],
        correctness:
            "Each element is read by consuming exactly its tag, its length, and its value bytes. A constructed element recurses until its value range is full, and a primitive element jumps over its payload, so the position advances monotonically. Bounds checks reject any header or value that would leave the input, and the final position check rejects trailing bytes. Therefore a successful parse is a complete decomposition of the input, and re-encoding its nodes reproduces the same bytes.",
        complexityRationale:
            "Every byte is consumed once by the tag, length, or value step, and each element adds a constant number of events. The parsed nodes and recorded events are linear in the input size, so time and space are both O(n).",
        uses: [
            "Reading X.509 certificates, keys, and signed messages",
            "Decoding LDAP, SNMP, and PKCS payloads",
            "Teaching tag-length-value formats and binary parsing",
        ],
        references: [
            "ITU-T, X.690: ASN.1 encoding rules: BER, CER, and DER, 2021",
            "Kaliski, RFC 5208: Public-Key Cryptography Standards (PKCS) #8, 2008",
        ],
        workedExample:
            "For 30 0C 02 01 2A 04 03 61 62 63 0C 02 68 69, the first tag 30 is a SEQUENCE with length 12. Inside are an INTEGER of length 1 holding 42, an OCTET STRING containing abc, and a UTF8String containing hi.",
    },
};

export default module;
