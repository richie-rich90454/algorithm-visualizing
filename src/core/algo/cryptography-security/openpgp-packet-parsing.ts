/**
 * openpgp-packet-parsing.ts - OpenPGP Packet Framing (RFC 4880)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An OpenPGP message is a sequence of packets. Each packet starts with a
 * header whose first octet is 1:
 *
 *   - New format (bit 6 set): the tag is the low six bits, followed by a
 *     one-, two-, five-octet, or partial body length.
 *   - Old format (bit 6 clear): the tag is bits 2 to 5 and bits 0 to 1 choose
 *     a one-, two-, four-octet, or indeterminate length.
 *
 * This module walks the byte stream, decodes each header, slices the body, and
 * records the packet tag, name, offset, and length.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - each byte is read at most once
 *   Space: O(n) - the packet list and the byte display
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every input byte is a bar labeled with its hexadecimal value.
 *   - Header bytes are YELLOW (comparing), the body is BLUE (active), and
 *     already parsed packets are GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Packet {
    tag: number;
    name: string;
    offset: number;
    headerLength: number;
    length: number;
}

const TAG_NAMES: Record<number, string> = {
    1: "Public-Key Encrypted Session Key",
    2: "Signature",
    3: "Symmetric-Key Encrypted Session Key",
    4: "One-Pass Signature",
    5: "Secret Key",
    6: "Public Key",
    7: "Secret Subkey",
    8: "Compressed Data",
    9: "Symmetrically Encrypted Data",
    10: "Marker",
    11: "Literal Data",
    12: "Trust",
    13: "User ID",
    14: "Public Subkey",
    17: "User Attribute",
    18: "Sym. Encrypted and Integrity Protected Data",
    19: "Modification Detection Code",
};

const DEFAULT_BYTES: number[] = (() => {
    const bytes: number[] = [0xcb, 5, 104, 101, 108, 108, 111];
    bytes.push(0xc1, 0xc0, 0x08);
    for (let i = 0; i < 200; i += 1) bytes.push(i & 0xff);
    bytes.push(0x88, 3, 1, 2, 3);
    return bytes;
})();

function tagName(tag: number): string {
    return TAG_NAMES[tag] ?? `Tag ${tag}`;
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
    let offset = 0;
    const packets: Packet[] = [];

    const frame = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState>,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(bytes, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            offset,
            packets: packets as unknown as MetaValue,
            ...extra,
        },
    });

    yield frame(`Read an OpenPGP packet stream of ${bytes.length} byte(s).`, 0, new Map());
    step += 1;

    while (offset < bytes.length) {
        const header = bytes[offset];
        if (header === undefined || (header & 0x80) === 0) break;
        const start = offset;
        const headerStates = new Map<number, EntityState>();
        headerStates.set(offset, "comparing");

        let tag: number;
        let body: number[] = [];

        if ((header & 0x40) !== 0) {
            tag = header & 0x3f;
            offset += 1;
            yield frame(`New-format header at offset ${start}: tag ${tag} (${tagName(tag)}).`, 1, headerStates, {
                tag,
                format: "new",
            });
            step += 1;

            let done = false;
            while (!done) {
                const first = bytes[offset];
                if (first === undefined) {
                    done = true;
                    break;
                }
                headerStates.set(offset, "comparing");
                if (first < 192) {
                    offset += 1;
                    const end = Math.min(bytes.length, offset + first);
                    for (let i = offset; i < end; i += 1) body.push(bytes[i] ?? 0);
                    offset = end;
                    done = true;
                } else if (first < 224) {
                    const second = bytes[offset + 1] ?? 0;
                    offset += 2;
                    const length = ((first - 192) << 8) + second + 192;
                    const end = Math.min(bytes.length, offset + length);
                    for (let i = offset; i < end; i += 1) body.push(bytes[i] ?? 0);
                    offset = end;
                    done = true;
                } else if (first === 255) {
                    const length =
                        ((bytes[offset + 1] ?? 0) << 24) |
                        ((bytes[offset + 2] ?? 0) << 16) |
                        ((bytes[offset + 3] ?? 0) << 8) |
                        (bytes[offset + 4] ?? 0);
                    offset += 5;
                    const end = Math.min(bytes.length, offset + length);
                    for (let i = offset; i < end; i += 1) body.push(bytes[i] ?? 0);
                    offset = end;
                    done = true;
                } else {
                    offset += 1;
                    const length = 1 << (first & 0x1f);
                    const wanted = offset + length;
                    const end = Math.min(bytes.length, wanted);
                    for (let i = offset; i < end; i += 1) body.push(bytes[i] ?? 0);
                    offset = end;
                    if (end < wanted) done = true;
                }
            }
        } else {
            tag = (header >> 2) & 0x0f;
            const lengthType = header & 0x03;
            offset += 1;
            let length = 0;
            if (lengthType === 0) {
                length = bytes[offset] ?? 0;
                offset += 1;
            } else if (lengthType === 1) {
                length = ((bytes[offset] ?? 0) << 8) | (bytes[offset + 1] ?? 0);
                offset += 2;
            } else if (lengthType === 2) {
                length =
                    ((bytes[offset] ?? 0) << 24) |
                    ((bytes[offset + 1] ?? 0) << 16) |
                    ((bytes[offset + 2] ?? 0) << 8) |
                    (bytes[offset + 3] ?? 0);
                offset += 4;
            } else {
                length = bytes.length - offset;
            }
            yield frame(`Old-format header at offset ${start}: tag ${tag} (${tagName(tag)}), length type ${lengthType}.`, 2, headerStates, {
                tag,
                format: "old",
            });
            step += 1;
            const end = Math.min(bytes.length, offset + length);
            for (let i = offset; i < end; i += 1) body.push(bytes[i] ?? 0);
            offset = end;
        }

        const packet: Packet = {
            tag,
            name: tagName(tag),
            offset: start,
            headerLength: offset - body.length - start,
            length: body.length,
        };
        packets.push(packet);

        yield frame(`Decoded body length ${body.length} for tag ${tag}.`, 3, headerStates, {
            tag,
            length: body.length,
        });
        step += 1;

        const bodyStates = new Map<number, EntityState>();
        for (let i = start; i < offset; i += 1) bodyStates.set(i, i < start + packet.headerLength ? "comparing" : "active");
        yield frame(
            `Slice the body and record packet ${tag} (${packet.name}) at offset ${start}.`,
            4,
            bodyStates,
            { tag, length: body.length },
        );
        step += 1;

        yield frame(`Packet ${packets.length} complete; next packet starts at offset ${offset}.`, 5, bodyStates, {
            tag,
            length: body.length,
        });
        step += 1;
    }

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < bytes.length; i += 1) finalStates.set(i, "sorted");
    yield frame(`Done: ${packets.length} packet(s) consumed ${offset} of ${bytes.length} byte(s).`, 6, finalStates);
}

const module: AlgorithmModule = {
    id: "openpgp-packet-parsing",
    name: "OpenPGP Packet Parsing",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { bytes: DEFAULT_BYTES },
    visualType: "array",
    run,
    pseudocode: [
        "read the first header octet of the next packet",
        "if bit 6 is set, take the tag from the low six bits",
        "otherwise take the tag from bits 2 to 5 and the length type from bits 0 to 1",
        "decode the body length: one, two, or five octets, or partial chunks",
        "slice the body and record the packet tag, name, offset, and length",
        "advance to the next packet and repeat until the stream ends",
        "return every packet and the total bytes consumed",
    ],
    education: {
        intuition:
            "OpenPGP packets are self-describing: one header octet says whether the packet uses the modern tag layout or the legacy layout, and the following octets say how long the body is. Once the length is known the body can be skipped without understanding its contents, which is exactly what a framing parser does.",
        invariants: [
            "Every packet starts with an octet whose high bit is set.",
            "The body length is known before the body is sliced.",
            "The offset only moves forward and never exceeds the input length.",
            "A new-format tag is at most 63 and an old-format tag is at most 15.",
        ],
        correctness:
            "The header decoding follows the two layouts defined by RFC 4880: the new format reads a six-bit tag and a variable-length size, while the old format reads a four-bit tag and a size whose width is selected by two bits. In both cases the body is exactly the declared number of following octets, so advancing by that amount lands on the next header. The loop stops when the stream is exhausted, so every packet is recorded exactly once.",
        complexityRationale:
            "Each header octet and each body octet is read at most once, so the walk is linear in the input length. The packet list and the byte display each hold O(n) entries.",
        uses: [
            "Inspecting the structure of encrypted and signed messages",
            "Teaching how length-prefixed binary protocols frame data",
            "Building tooling that extracts keys or signatures from keyrings",
        ],
        references: [
            "Callas, Donnerhacke, Finney, Shaw, and Thayer, RFC 4880: OpenPGP Message Format, 2007",
            "RFC 9580: OpenPGP, 2024",
        ],
        workedExample:
            "The bytes CB 05 68 65 6C 6C 6F form a new-format literal-data packet: CB has bit 6 set and tag 11, the length octet 05 declares five body bytes, and the body spells hello. The bytes 88 03 01 02 03 form an old-format signature packet: 88 has bit 6 clear, tag 2, and length type 0, so one octet gives the body length 3.",
    },
};

export default module;
