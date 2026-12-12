/**
 * dns-name-wire-parsing.ts – DNS Name Wire Parsing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A domain name in the DNS wire format is a sequence of length-prefixed
 * labels ending with a zero byte. To save space, a message may repeat a name
 * with a compression pointer: a length byte whose top two bits are 11 carries
 * a 14-bit offset back into the same message. Parsing follows the pointer,
 * keeps collecting labels, and remembers where the original name ended so the
 * caller can continue after it.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n bytes visited, pointers included
 *   Space: O(labels) for the decoded name
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The message is drawn as a grid of hex byte cells, 16 per row.
 *   - Bytes being read are YELLOW (comparing).
 *   - Bytes already visited are GREEN (visited).
 *   - The pointer target is ORANGE (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A pointer never moves the end-of-name offset; only the first pass does.
 *   - Revisiting an offset means the pointers form a loop, so parsing stops.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Typical DNS query followed by an answer name that compresses to a pointer. */
const DEFAULT_BYTES = [
    0x12, 0x34, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 3, 119, 119, 119, 7,
    101, 120, 97, 109, 112, 108, 101, 3, 99, 111, 109, 0, 0, 1, 0, 1, 0xc0, 0x0c, 0, 1, 0, 1,
];

/** Build one byte cell at the given message offset. */
function cell(index: number, value: number, state: EntityState): VisualEntity {
    return {
        id: `byte-${index}`,
        type: "cell" as const,
        label: value.toString(16).toUpperCase().padStart(2, "0"),
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, row: Math.floor(index / 16), col: index % 16 },
    };
}

/**
 * The DNS name parser generator.
 *
 * @param input `{ bytes, offset }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { bytes?: number[]; offset?: number } | null) ?? {};
    const bytes = Array.isArray(task.bytes)
        ? task.bytes.map((value) => Number(value) & 0xff)
        : DEFAULT_BYTES;
    const start =
        typeof task.offset === "number" ? Math.max(0, Math.min(task.offset, bytes.length)) : 33;

    const labels: string[] = [];
    const consumed = new Set<number>();
    const seen = new Set<number>();
    let pos = start;
    let end = start;
    let jumped = false;
    let pointerTarget = -1;
    let step = 0;

    const frame = (
        from: number,
        to: number,
        description: string,
        codeLineNumber: number,
        done = false,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: bytes.map((value, index) => {
            let state: EntityState = "idle";
            if (index >= from && index < to) state = "comparing";
            else if (consumed.has(index)) state = done ? "sorted" : "visited";
            else if (index === pointerTarget) state = "highlight";
            return cell(index, value, state);
        }),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            offset: start,
            position: pos,
            pointer: pointerTarget,
            decoded: labels.join("."),
        },
    });

    yield frame(
        start,
        Math.min(start + 1, bytes.length),
        `Start at offset ${start} with an empty label list.`,
        0,
    );

    while (true) {
        if (pos >= bytes.length) break;
        const lengthByte = bytes[pos] ?? 0;
        consumed.add(pos);
        yield frame(pos, pos + 1, `Read the length byte ${lengthByte} at offset ${pos}.`, 1);

        if (lengthByte === 0) {
            if (!jumped) end = pos + 1;
            yield frame(pos, pos + 1, "Zero length: the name is complete.", 2);
            break;
        }

        if ((lengthByte & 0xc0) === 0xc0) {
            if (pos + 1 >= bytes.length) break;
            const pointer = ((lengthByte & 0x3f) << 8) | (bytes[pos + 1] ?? 0);
            consumed.add(pos + 1);
            yield frame(
                pos,
                pos + 2,
                `Top bits are 11: this is a pointer to offset ${pointer}.`,
                3,
            );
            if (!jumped) {
                end = pos + 2;
                jumped = true;
            }
            if (seen.has(pointer)) {
                yield frame(
                    pos,
                    pos + 2,
                    `Offset ${pointer} was already visited; stop to avoid a loop.`,
                    3,
                );
                break;
            }
            seen.add(pointer);
            pointerTarget = pointer;
            yield frame(pos, pos + 2, `Jump to ${pointer}; the end offset stays at ${end}.`, 6);
            pos = pointer;
            continue;
        }

        if ((lengthByte & 0xc0) !== 0) {
            pos += 1;
            continue;
        }

        const labelEnd = Math.min(pos + 1 + lengthByte, bytes.length);
        const label = bytes
            .slice(pos + 1, labelEnd)
            .map((value) => String.fromCharCode(value))
            .join("");
        yield frame(pos, labelEnd, `Read ${lengthByte} label byte(s).`, 4);
        for (let index = pos; index < labelEnd; index += 1) consumed.add(index);
        labels.push(label);
        yield frame(pos, labelEnd, `Append the label "${label}".`, 5);
        pos = labelEnd;
        yield frame(pos, Math.min(pos + 1, bytes.length), "Repeat with the next length byte.", 7);
    }

    if (!jumped && end < pos) end = pos;
    yield frame(start, end, `Done: ${labels.join(".") || "<root>"}.`, 8, true);
}

/** The DNS name parser module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "DNS names are linked lists of labels stored in the message itself. Each label is a length byte followed by that many characters, and a zero byte terminates the list. Compression replaces a repeated suffix with a two-byte pointer to where it was first written, so the parser follows the pointer like a jump instruction.",
        invariants: [
            "The label list always describes the name read so far.",
            "The end offset is fixed by the first, non-jumped pass and never moved by a pointer.",
            "A pointer target is always an earlier offset in a valid message, so following pointers terminates.",
        ],
        correctness:
            "The parser reads length bytes in order. A normal length appends its label and advances, a zero length ends the name, and a pointer restarts the scan at the referenced offset while keeping the recorded end. Because each pointer is recorded and revisited offsets stop the scan, the loop terminates even on malformed input, and the collected labels are exactly the labels of the name.",
        complexityRationale:
            "Every byte read is charged to a visited offset, and each offset is followed at most once thanks to the seen set, so the total work is linear in the message size. The label list and visited sets are bounded by the message length.",
        uses: [
            "Parsing DNS queries and responses",
            "Building and validating zone-file or resolver tooling",
            "Teaching pointer-based compression in binary formats",
        ],
        references: [
            "Mockapetris, RFC 1035: Domain Names – Implementation and Specification, 1987",
            "Mockapetris, RFC 1034: Domain Names – Concepts and Facilities, 1987",
        ],
        workedExample:
            "In a query for www.example.com the name occupies offsets 12 through 28. An answer that repeats it stores C0 0C at offset 33; parsing there jumps to 12, collects www, example, com, and stops at the zero byte, while the end offset remains 35.",
    },
    id: "dns-name-wire-parsing",
    name: "DNS Name Wire Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { bytes: DEFAULT_BYTES, offset: 33 },
    visualType: "grid",
    run,
    pseudocode: [
        "start at the name offset with an empty label list",
        "read the length byte",
        "if it is zero, the name is complete",
        "if the top two bits are 11, read the 14-bit pointer and jump there",
        "otherwise read that many label bytes",
        "append the label and advance past it",
        "remember the jump position so the end offset is not counted twice",
        "repeat until a zero length byte",
        "done: join the labels with dots",
    ],
};

export default module;
