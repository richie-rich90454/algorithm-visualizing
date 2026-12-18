/**
 * cbor-decoding.ts – CBOR Decoding (Definite-Length Subset)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * CBOR (Concise Binary Object Representation, RFC 8949) packs typed values
 * into a self-describing byte stream. The first byte splits into a major type
 * in the high three bits and an argument in the low five bits. Small arguments
 * are inline; larger ones follow as 1, 2, 4, or 8 big-endian bytes. The major
 * type then decides whether the argument is an integer, a payload length, a
 * container size, a tag, or a simple value.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – every byte is read once
 *   Space: O(d) for the decoded value of depth d
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each input byte is a cell labeled with its hex value.
 *   - Bytes being read are YELLOW (comparing); consumed bytes are GREEN.
 *   - The decoded value is reported in the caption and metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The major type and argument are decoded before any payload is touched.
 *   - Containers recurse, so the same reader handles arbitrarily nested items.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/** The encoded array [1, "a", true] used when no input is provided. */
const DEFAULT_BYTES = [0x83, 0x01, 0x61, 0x61, 0xf5];

/**
 * Parse a whitespace-separated hex string.
 *
 * @param hex The hex text.
 * @returns The bytes, or null when the text is malformed.
 */
function toBytes(hex: string): number[] | null {
    const clean = hex.replace(/\s+/g, "");
    if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) return null;
    const bytes: number[] = [];
    for (let i = 0; i < clean.length; i += 2)
        bytes.push(Number.parseInt(clean.slice(i, i + 2), 16));
    return bytes;
}

/**
 * Build the byte cells for a frame.
 *
 * @param bytes The full input.
 * @param consumed Which bytes are already decoded.
 * @param active Which bytes are being read now.
 * @returns Cell entities in a sixteen-column grid.
 */
function makeCells(bytes: number[], consumed: boolean[], active: number[]): VisualEntity[] {
    return bytes.map((byte, index) => {
        const state: EntityState = active.includes(index)
            ? "comparing"
            : consumed[index]
              ? "sorted"
              : "unvisited";
        return {
            id: `byte-${index}`,
            type: "cell" as const,
            label: byte.toString(16).padStart(2, "0"),
            value: byte,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, row: Math.floor(index / 16), col: index % 16 },
        };
    });
}

/**
 * The CBOR decoder generator.
 *
 * @param input `{ hex }` – the encoded bytes as hex text.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { hex?: string } | null) ?? {};
    const bytes = (typeof task.hex === "string" ? toBytes(task.hex) : null) ?? DEFAULT_BYTES;
    const consumed = new Array<boolean>(bytes.length).fill(false);

    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        active: number[],
        meta: Record<string, MetaValue>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(bytes, consumed, active),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta,
    });

    const mark = (from: number, to: number): void => {
        for (let i = from; i < to && i < consumed.length; i += 1) consumed[i] = true;
    };

    yield frame(`Start decoding ${bytes.length} CBOR byte(s).`, 0, [], { total: bytes.length });
    step += 1;

    const decode = function* (
        start: number,
    ): Generator<VisualFrame, { value: MetaValue; next: number }, unknown> {
        const initial = bytes[start] ?? 0;
        const major = initial >> 5;
        const info = initial & 0x1f;

        yield frame(
            `Initial byte 0x${initial.toString(16).padStart(2, "0")}: major type ${major}, info ${info}.`,
            1,
            [start],
            { major, info },
        );
        step += 1;

        let argument = info;
        let position = start + 1;
        if (info === 24) {
            argument = bytes[position] ?? 0;
            position += 1;
        } else if (info === 25) {
            argument = ((bytes[position] ?? 0) << 8) | (bytes[position + 1] ?? 0);
            position += 2;
        } else if (info === 26) {
            argument = 0;
            for (let i = 0; i < 4; i += 1) argument = argument * 256 + (bytes[position + i] ?? 0);
            position += 4;
        } else if (info === 27) {
            argument = 0;
            for (let i = 0; i < 8; i += 1) argument = argument * 256 + (bytes[position + i] ?? 0);
            position += 8;
        }

        yield frame(
            `Argument ${argument} from the low five bits and any following bytes.`,
            2,
            [start],
            {
                major,
                argument,
            },
        );
        step += 1;

        if (major === 0 || major === 1) {
            const value = major === 0 ? argument : -1 - argument;
            mark(start, position);
            yield frame(`Major type ${major}: integer ${value}.`, 3, [], { value });
            step += 1;
            return { value, next: position };
        }

        if (major === 2 || major === 3) {
            const payload = bytes.slice(position, position + argument);
            const text = new TextDecoder("utf-8").decode(new Uint8Array(payload));
            const value: MetaValue =
                major === 2
                    ? payload.map((byte) => byte.toString(16).padStart(2, "0")).join(" ")
                    : text;
            position += argument;
            mark(start, position);
            yield frame(`Major type ${major}: ${argument}-byte payload "${text}".`, 4, [], {
                length: argument,
            });
            step += 1;
            return { value, next: position };
        }

        if (major === 4) {
            const items: MetaValue[] = [];
            mark(start, position);
            yield frame(`Major type 4: array of ${argument} item(s).`, 5, [], { count: argument });
            step += 1;
            for (let i = 0; i < argument; i += 1) {
                const decoded = yield* decode(position);
                position = decoded.next;
                items.push(decoded.value);
            }
            return { value: items, next: position };
        }

        if (major === 5) {
            const map: Record<string, MetaValue> = {};
            mark(start, position);
            yield frame(`Major type 5: map of ${argument} pair(s).`, 5, [], { count: argument });
            step += 1;
            for (let i = 0; i < argument; i += 1) {
                const key = yield* decode(position);
                position = key.next;
                const entry = yield* decode(position);
                position = entry.next;
                map[String(key.value)] = entry.value;
            }
            return { value: map, next: position };
        }

        if (major === 6) {
            yield frame(`Major type 6: tag ${argument}, decode the tagged item.`, 6, [], {
                tag: argument,
            });
            step += 1;
            const tagged = yield* decode(position);
            mark(start, tagged.next);
            return { value: { tag: argument, value: tagged.value }, next: tagged.next };
        }

        const simple =
            info === 20 ? false : info === 21 ? true : info === 22 ? null : `simple-${argument}`;
        mark(start, position);
        yield frame(`Major type 7: simple value ${JSON.stringify(simple)}.`, 6, [], {
            simple: String(simple),
        });
        step += 1;
        return { value: simple, next: position };
    };

    const decoded = yield* decode(0);

    yield frame(`Done: decoded ${JSON.stringify(decoded.value)}.`, 7, [], {
        value: decoded.value,
        bytesRead: decoded.next,
        total: bytes.length,
    });
}

/** The CBOR decoder module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Every CBOR item starts with one byte that names a major type and carries a small argument. When the argument does not fit in five bits, it is spelled out in the following bytes, big-endian. The major type then says whether that number is a value, a length, or a count of nested items.",
        invariants: [
            "The reader position only moves forward and always lands on the next undecoded item.",
            "Every consumed byte belongs to exactly one decoded item.",
        ],
        correctness:
            "The initial byte uniquely determines the major type and the inline argument. Reading the optional argument bytes in big-endian order reconstructs the intended number. By structural induction on nesting depth, each major-type case builds the value described by the encoding and advances the position exactly past its bytes, so the top-level call returns the encoded value and stops at its final byte.",
        complexityRationale:
            "Each byte is inspected once, either as an initial byte, an argument byte, or payload. Container items are decoded once each, so the total work is linear in the input size. The recursion depth is bounded by the nesting depth of the value.",
        uses: [
            "Compact transport of structured data in IoT protocols",
            "COSE and WebAuthn attestation objects",
            "Binary configuration and message formats",
        ],
        references: [
            "Bormann and Hoffman, RFC 8949: Concise Binary Object Representation (CBOR)",
            "Bormann, RFC 7049: Concise Binary Object Representation (CBOR)",
        ],
        workedExample:
            'The bytes 83 01 61 61 f5 start with 0x83: major type 4, argument 3, an array of three items. Then 0x01 is the integer 1, 0x61 0x61 is a one-byte text string "a", and 0xf5 is true. The decoded value is [1, "a", true].',
    },
    id: "cbor-decoding",
    name: "CBOR Decoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(d)" },
    // An array holding an integer, a text string, and a simple value.
    defaultInput: { hex: "83 01 61 61 f5" },
    visualType: "grid",
    run,
    pseudocode: [
        "start at byte 0 with an empty result stack",
        "read the initial byte; major type is the high three bits, info the low five",
        "decode the argument: inline or 1, 2, 4, or 8 big-endian bytes",
        "for integers, push the value (negative for major type 1)",
        "for byte and text strings, read the payload of that length",
        "for arrays and maps, push a container and decode its items",
        "for tags and simple values, read the following item or the simple code",
        "done: report the decoded value",
    ],
};

export default module;
