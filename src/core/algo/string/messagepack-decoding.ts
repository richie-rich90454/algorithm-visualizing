/**
 * messagepack-decoding.ts – MessagePack Binary Decoding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * MessagePack packs JSON-like data into a compact binary form. The first byte
 * of every value is a tag that encodes both the type and, for small values, the
 * payload itself. Positive and negative fixints carry their value inline,
 * fixed strings and arrays carry a short length in the low bits, and larger
 * values use a dedicated tag followed by big-endian length or payload bytes.
 * Decoding therefore walks the byte stream recursively: read a tag, read its
 * payload, and for containers decode exactly as many children as the length
 * announces.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – each byte is read once
 *   Space: O(d) – recursion depth d, plus the decoded value
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every byte of the input is a cell in one row.
 *   - Bytes already consumed are GRAY (visited).
 *   - The bytes of the current tag or payload are YELLOW (comparing).
 *   - The decoded value so far is reported in the frame metadata.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The format is self-delimiting: lengths tell the decoder where to stop.
 *   - Containers nest, so a stack (or recursion) tracks the current parent.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface State {
    bytes: number[];
    pos: number;
    step: number;
    decoded: number;
    view: DataView;
}

function hex(value: number): string {
    return value.toString(16).padStart(2, "0");
}

function makeBytes(bytes: number[], active: Set<number>, consumed: number): VisualEntity[] {
    return bytes.map((value, index) => ({
        id: `byte-${index}`,
        type: "cell" as const,
        label: hex(value),
        value,
        state: (active.has(index)
            ? "comparing"
            : index < consumed
              ? "visited"
              : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index },
    }));
}

function emit(
    state: State,
    description: string,
    codeLineNumber: number,
    active: number[],
    extra: Record<string, MetaValue> = {},
): VisualFrame {
    const frame: VisualFrame = {
        stepNumber: state.step,
        entities: makeBytes(state.bytes, new Set(active), state.pos),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { cursor: state.pos, decoded: state.decoded, ...extra },
    };
    state.step += 1;
    return frame;
}

function range(start: number, length: number): number[] {
    return Array.from({ length }, (_, offset) => start + offset);
}

function readUint(state: State, length: number): number {
    let value = 0;
    for (let i = 0; i < length; i += 1) value = value * 256 + (state.bytes[state.pos + i] ?? 0);
    state.pos += length;
    return value;
}

function readUint64(state: State): bigint {
    let value = 0n;
    for (let i = 0; i < 8; i += 1) value = (value << 8n) | BigInt(state.bytes[state.pos + i] ?? 0);
    state.pos += 8;
    return value;
}

function describe(value: unknown): string {
    if (value === null) return "nil";
    if (Array.isArray(value)) return `array of ${value.length}`;
    if (typeof value === "object") return `map with ${Object.keys(value as object).length} key(s)`;
    return `${typeof value} ${String(value)}`;
}

function* decodeValue(state: State, depth: number): Generator<VisualFrame, unknown, unknown> {
    if (state.pos >= state.bytes.length) {
        yield emit(state, "No bytes remain; returning nil.", 7, [], { depth, value: null });
        return null;
    }
    if (depth > 64) {
        yield emit(state, "Nesting is deeper than the supported limit; returning nil.", 7, [], {
            depth,
            value: null,
        });
        return null;
    }

    const tagIndex = state.pos;
    const tag = state.bytes[state.pos] as number;
    state.pos += 1;
    yield emit(state, `Read tag 0x${hex(tag)} at byte ${tagIndex}.`, 1, [tagIndex], { depth });

    let value: unknown = null;

    if (tag <= 0x7f) {
        value = tag;
        yield emit(state, `Positive fixint: ${tag}.`, 2, [tagIndex], { depth, value: tag });
    } else if (tag >= 0xe0) {
        value = tag - 256;
        yield emit(state, `Negative fixint: ${String(value)}.`, 2, [tagIndex], {
            depth,
            value: value as number,
        });
    } else if (tag >= 0x80 && tag <= 0x8f) {
        const count = tag & 0x0f;
        yield emit(state, `Fixmap with ${count} key/value pair(s).`, 5, [tagIndex], { depth });
        const map: Record<string, unknown> = {};
        for (let index = 0; index < count && state.pos < state.bytes.length; index += 1) {
            const key = yield* decodeValue(state, depth + 1);
            const entry = yield* decodeValue(state, depth + 1);
            map[String(key)] = entry;
        }
        value = map;
    } else if (tag >= 0x90 && tag <= 0x9f) {
        const count = tag & 0x0f;
        yield emit(state, `Fixarray with ${count} item(s).`, 5, [tagIndex], { depth });
        const array: unknown[] = [];
        for (let index = 0; index < count && state.pos < state.bytes.length; index += 1)
            array.push(yield* decodeValue(state, depth + 1));
        value = array;
    } else if (tag >= 0xa0 && tag <= 0xbf) {
        const length = tag & 0x1f;
        const start = state.pos;
        const slice = state.bytes.slice(start, start + length);
        state.pos += length;
        value = new TextDecoder().decode(Uint8Array.from(slice));
        yield emit(
            state,
            `Fixstr of length ${length}: "${String(value)}".`,
            4,
            range(start, length),
            { depth, value: value as string },
        );
    } else {
        switch (tag) {
            case 0xc0:
                value = null;
                yield emit(state, "Nil.", 2, [tagIndex], { depth, value: null });
                break;
            case 0xc2:
                value = false;
                yield emit(state, "Boolean false.", 2, [tagIndex], { depth, value: false });
                break;
            case 0xc3:
                value = true;
                yield emit(state, "Boolean true.", 2, [tagIndex], { depth, value: true });
                break;
            case 0xc4:
            case 0xc5:
            case 0xc6: {
                const width = tag === 0xc4 ? 1 : tag === 0xc5 ? 2 : 4;
                const length = readUint(state, width);
                const start = state.pos;
                const end = Math.min(state.bytes.length, start + length);
                const slice = state.bytes.slice(start, end);
                state.pos = end;
                value = slice;
                yield emit(
                    state,
                    `Binary payload of ${length} byte(s).`,
                    4,
                    range(start, end - start),
                    { depth },
                );
                break;
            }
            case 0xca:
            case 0xcb: {
                const width = tag === 0xca ? 4 : 8;
                const start = state.pos;
                if (start + width > state.bytes.length) {
                    state.pos = state.bytes.length;
                    yield emit(
                        state,
                        `Truncated float${width * 8}; reading it as nil.`,
                        3,
                        range(start, state.bytes.length - start),
                        { depth, value: null },
                    );
                    value = null;
                    break;
                }
                value =
                    width === 4
                        ? state.view.getFloat32(start, false)
                        : state.view.getFloat64(start, false);
                state.pos += width;
                yield emit(state, `Float${width * 8}: ${String(value)}.`, 3, range(start, width), {
                    depth,
                    value: value as number,
                });
                break;
            }
            case 0xcc:
            case 0xcd:
            case 0xce: {
                const width = 1 << (tag - 0xcc);
                const start = state.pos;
                value = readUint(state, width);
                yield emit(
                    state,
                    `Unsigned integer (${width} byte(s)): ${String(value)}.`,
                    3,
                    range(start, width),
                    { depth, value: value as number },
                );
                break;
            }
            case 0xcf: {
                const start = state.pos;
                const big = readUint64(state);
                value = Number(big);
                yield emit(
                    state,
                    `Unsigned 64-bit integer: ${big.toString()}.`,
                    3,
                    range(start, 8),
                    { depth, value: value as number },
                );
                break;
            }
            case 0xd0:
            case 0xd1:
            case 0xd2: {
                const width = 1 << (tag - 0xd0);
                const start = state.pos;
                let raw = readUint(state, width);
                const limit = 2 ** (width * 8 - 1);
                if (raw >= limit) raw -= 2 ** (width * 8);
                value = raw;
                yield emit(
                    state,
                    `Signed integer (${width} byte(s)): ${raw}.`,
                    3,
                    range(start, width),
                    { depth, value: raw },
                );
                break;
            }
            case 0xd3: {
                const start = state.pos;
                const big = BigInt.asIntN(64, readUint64(state));
                value = Number(big);
                yield emit(state, `Signed 64-bit integer: ${big.toString()}.`, 3, range(start, 8), {
                    depth,
                    value: value as number,
                });
                break;
            }
            case 0xd9:
            case 0xda:
            case 0xdb: {
                const width = tag === 0xd9 ? 1 : tag === 0xda ? 2 : 4;
                const length = readUint(state, width);
                const start = state.pos;
                const end = Math.min(state.bytes.length, start + length);
                const slice = state.bytes.slice(start, end);
                state.pos = end;
                value = new TextDecoder().decode(Uint8Array.from(slice));
                yield emit(
                    state,
                    `String of length ${length}: "${String(value)}".`,
                    4,
                    range(start, end - start),
                    { depth, value: value as string },
                );
                break;
            }
            case 0xdc:
            case 0xdd: {
                const width = tag === 0xdc ? 2 : 4;
                const count = readUint(state, width);
                yield emit(state, `Array of ${count} item(s).`, 5, [tagIndex], { depth });
                const array: unknown[] = [];
                for (let index = 0; index < count && state.pos < state.bytes.length; index += 1)
                    array.push(yield* decodeValue(state, depth + 1));
                value = array;
                break;
            }
            case 0xde:
            case 0xdf: {
                const width = tag === 0xde ? 2 : 4;
                const count = readUint(state, width);
                yield emit(state, `Map of ${count} pair(s).`, 5, [tagIndex], { depth });
                const map: Record<string, unknown> = {};
                for (let index = 0; index < count && state.pos < state.bytes.length; index += 1) {
                    const key = yield* decodeValue(state, depth + 1);
                    const entry = yield* decodeValue(state, depth + 1);
                    map[String(key)] = entry;
                }
                value = map;
                break;
            }
            default:
                yield emit(state, `Reserved tag 0x${hex(tag)} decoded as nil.`, 2, [tagIndex], {
                    depth,
                    value: null,
                });
                value = null;
                break;
        }
    }

    state.decoded += 1;
    yield emit(state, `Attach ${describe(value)} to its parent.`, 6, [], {
        depth,
        value: value as MetaValue,
    });
    return value;
}

/**
 * The MessagePack decoding generator.
 *
 * @param input `{ bytes }` – the encoded byte sequence.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { bytes?: number[] } | null) ?? {};
    const bytes = Array.isArray(task.bytes)
        ? task.bytes.map(Number).slice(0, 256)
        : [0x93, 0xa2, 0x68, 0x69, 0xcc, 0x2a, 0xc3];
    const state: State = {
        bytes,
        pos: 0,
        step: 0,
        decoded: 0,
        view: new DataView(Uint8Array.from(bytes).buffer),
    };

    yield emit(state, "Start decoding at byte 0.", 0, [], { depth: 0 });
    const value = yield* decodeValue(state, 0);
    yield emit(state, "All bytes consumed; return the root value.", 7, [], {
        depth: 0,
        value: value as MetaValue,
    });
}

/** The MessagePack Decoding module, registered with the engine. */
const module: AlgorithmModule = {
    id: "messagepack-decoding",
    name: "MessagePack Decoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(d)" },
    defaultInput: { bytes: [0x93, 0xa2, 0x68, 0x69, 0xcc, 0x2a, 0xc3] },
    visualType: "grid",
    run,
    pseudocode: [
        "start at byte 0 with an empty stack of containers",
        "read the type byte and decode its tag",
        "for a fixed integer or boolean, read the inline value",
        "for a variable integer or float, read the big-endian payload",
        "for a string or binary, read the length then that many bytes",
        "for an array or map, read the length and decode that many items recursively",
        "attach each decoded value to its parent container",
        "return the root value when all bytes are consumed",
    ],
    education: {
        intuition:
            "MessagePack is a prefix code for data: the first byte says what is coming, and for small values it even contains the value. Containers announce how many children follow, so a recursive reader always knows exactly where each value ends and the stream needs no separators.",
        invariants: [
            "The cursor always sits at the first unread byte of the current value.",
            "Every recursive call consumes exactly one complete value.",
            "A container is attached only after all of its announced children are attached.",
        ],
        correctness:
            "The decoder reads a tag, interprets it according to the format table, and consumes exactly the payload that tag declares. Fixed tags have no payload, length-prefixed tags read their length first, and container tags recurse once per announced child. By induction on nesting depth each call returns the value encoded at the cursor and leaves the cursor at the next value, so the root call decodes the whole stream.",
        complexityRationale:
            "Each byte belongs to exactly one tag, length field, or payload and is read once, so time is linear. The only auxiliary storage beyond the decoded value is the recursion stack, whose height is the nesting depth d.",
        uses: [
            "Efficient RPC and message serialization",
            "Storing structured logs and configuration in compact form",
            "Interchange between services written in different languages",
        ],
        references: [
            "Furuhashi, MessagePack Specification, msgpack.org",
            "Sedgewick and Wayne, Algorithms, on prefix-free encodings",
        ],
        workedExample:
            'The bytes `93 a2 68 69 cc 2a c3` decode as follows: `93` is a fixarray of length 3, `a2 68 69` is the fixstr "hi", `cc 2a` is a uint8 with value 42, and `c3` is true. The result is ["hi", 42, true].',
    },
};

export default module;
