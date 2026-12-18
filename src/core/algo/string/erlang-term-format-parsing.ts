/**
 * erlang-term-format-parsing.ts – Erlang External Term Format (ETF) parsing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Erlang External Term Format is a self-describing binary encoding used
 * between Erlang nodes, in distribution, and in file storage. A stream starts
 * with the version byte 131, followed by one term. Every term begins with a tag
 * byte: small and large integers, atoms, binaries, strings, tuples, lists, and
 * maps each have their own tag and a tag-specific payload. Compound terms
 * recursively contain further terms, so a tiny recursive descent parser reads
 * the whole value.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – every byte is read once
 *   Space: O(depth) for the parser stack plus the decoded term
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bytes already consumed are GREEN (sorted).
 *   - The byte just read is YELLOW (comparing).
 *   - Unread bytes are gray (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The format is self-describing: lengths and arities are stored inline.
 *   - All multi-byte integers are big-endian.
 *   - Truncated or unknown input is reported, never thrown.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** One decoded Erlang term. */
type Term =
    | { kind: "integer"; value: number }
    | { kind: "float"; value: number }
    | { kind: "atom"; value: string }
    | { kind: "binary"; value: string }
    | { kind: "string"; value: string }
    | { kind: "tuple"; elements: Term[] }
    | { kind: "list"; elements: Term[]; tail: Term }
    | { kind: "map"; pairs: Array<{ key: Term; value: Term }> }
    | { kind: "unknown"; tag: number };

/** Human-readable tag names for the frames. */
const TAG_NAMES: Record<number, string> = {
    97: "SMALL_INTEGER_EXT",
    98: "INTEGER_EXT",
    99: "FLOAT_EXT",
    104: "SMALL_TUPLE_EXT",
    105: "LARGE_TUPLE_EXT",
    106: "NIL_EXT",
    107: "STRING_EXT",
    108: "LIST_EXT",
    109: "BINARY_EXT",
    116: "MAP_EXT",
    118: "ATOM_UTF8_EXT",
    119: "SMALL_ATOM_UTF8_EXT",
};

/**
 * Render a byte string, escaping anything that is not printable ASCII.
 *
 * @param value The raw bytes as characters.
 * @returns A display string.
 */
function printable(value: string): string {
    let out = "";
    for (const ch of value) {
        const code = ch.charCodeAt(0);
        out += code >= 32 && code < 127 ? ch : `\\x${code.toString(16).padStart(2, "0")}`;
    }
    return out;
}

/**
 * Render a decoded term in Erlang-like notation.
 *
 * @param term The term.
 * @returns A compact display string.
 */
function showTerm(term: Term): string {
    switch (term.kind) {
        case "integer":
            return String(term.value);
        case "float":
            return String(term.value);
        case "atom":
            return term.value;
        case "binary":
            return `<<"${printable(term.value)}">>`;
        case "string":
            return `"${printable(term.value)}"`;
        case "tuple":
            return `{${term.elements.map(showTerm).join(",")}}`;
        case "list":
            return term.tail.kind === "atom" && term.tail.value === "nil"
                ? `[${term.elements.map(showTerm).join(",")}]`
                : `[${term.elements.map(showTerm).join(",")}|${showTerm(term.tail)}]`;
        case "map":
            return `#{${term.pairs.map((pair) => `${showTerm(pair.key)}=>${showTerm(pair.value)}`).join(",")}}`;
        default:
            return `?${term.tag}`;
    }
}

/**
 * Byte entities for a frame, colored by how far the parser has advanced.
 *
 * @param bytes The input bytes.
 * @param offset The current read offset.
 * @returns Character entities for the text layout.
 */
function byteEntities(bytes: number[], offset: number): VisualEntity[] {
    return bytes.map((byte, index) => ({
        id: `byte-${index}`,
        type: "character" as const,
        label: byte.toString(16).padStart(2, "0"),
        value: byte,
        state: (index < offset - 1
            ? "sorted"
            : index === offset - 1
              ? "comparing"
              : "idle") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, byte },
    }));
}

/**
 * The ETF parser generator.
 *
 * @param input `{ bytes }` or `{ term }` where term is a display string.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { bytes?: number[] } | null) ?? {};
    const bytes = (Array.isArray(task.bytes) ? task.bytes : DEFAULT_BYTES)
        .map((byte) => byte & 0xff)
        .slice(0, 400);

    let step = 0;
    let offset = 0;
    let truncated = false;
    const maxDepth = 64;

    const emit = function* (
        line: number,
        description: string,
        meta: Record<string, number | string | boolean>,
    ): Generator<VisualFrame, void, unknown> {
        yield {
            stepNumber: step,
            entities: byteEntities(bytes, offset),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "text",
            meta: { offset, ...meta },
        };
        step += 1;
    };

    const readByte = (): number => {
        if (offset >= bytes.length) {
            truncated = true;
            return 0;
        }
        const value = bytes[offset] ?? 0;
        offset += 1;
        return value;
    };

    const readUint = (count: number): number => {
        let value = 0;
        for (let i = 0; i < count; i += 1) value = value * 256 + readByte();
        return value;
    };

    const readInt32 = (): number => {
        const value = readUint(4);
        return value >= 0x80000000 ? value - 0x100000000 : value;
    };

    const readBytes = (count: number): string => {
        let out = "";
        for (let i = 0; i < count; i += 1) {
            if (offset >= bytes.length) {
                truncated = true;
                break;
            }
            out += String.fromCharCode(readByte());
        }
        return out;
    };

    function* parseTerm(depth: number): Generator<VisualFrame, Term, unknown> {
        if (depth > maxDepth || offset >= bytes.length) {
            if (offset >= bytes.length) truncated = true;
            return { kind: "unknown", tag: -1 };
        }
        const tag = readByte();
        yield* emit(
            1,
            `Tag ${tag} (${TAG_NAMES[tag] ?? "unknown"}) starts a term at depth ${depth}.`,
            {
                tag,
                depth,
            },
        );

        switch (tag) {
            case 97: {
                const value = readByte();
                yield* emit(2, `SMALL_INTEGER_EXT: one byte holds the value ${value}.`, {
                    tag,
                    value,
                });
                return { kind: "integer", value };
            }
            case 98: {
                const value = readInt32();
                yield* emit(2, `INTEGER_EXT: four signed bytes hold the value ${value}.`, {
                    tag,
                    value,
                });
                return { kind: "integer", value };
            }
            case 99: {
                const raw = readBytes(31);
                const value = Number(raw.replace(/\0.*$/, "").trim());
                yield* emit(
                    2,
                    `FLOAT_EXT: thirty-one bytes spell the number ${Number.isFinite(value) ? value : "?"}.`,
                    {
                        tag,
                    },
                );
                return { kind: "float", value: Number.isFinite(value) ? value : 0 };
            }
            case 118:
            case 119:
            case 107:
            case 109: {
                const length = tag === 119 ? readByte() : readUint(tag === 109 ? 4 : 2);
                const value = readBytes(length);
                const label =
                    tag === 118 || tag === 119 ? "atom" : tag === 109 ? "binary" : "string";
                yield* emit(
                    2,
                    `Length prefix ${length} followed by ${length} byte(s) of ${label} data.`,
                    {
                        tag,
                        length,
                    },
                );
                if (tag === 118 || tag === 119) return { kind: "atom", value };
                if (tag === 109) return { kind: "binary", value };
                return { kind: "string", value };
            }
            case 104:
            case 105: {
                const arity = tag === 104 ? readByte() : readUint(4);
                yield* emit(
                    3,
                    `Tuple tag with arity ${arity}: parse ${arity} element(s) in order.`,
                    {
                        tag,
                        arity,
                    },
                );
                const elements: Term[] = [];
                for (let i = 0; i < arity && offset < bytes.length; i += 1) {
                    elements.push(yield* parseTerm(depth + 1));
                }
                return { kind: "tuple", elements };
            }
            case 108: {
                const count = readUint(4);
                yield* emit(3, `List tag with ${count} element(s): parse each, then the tail.`, {
                    tag,
                    count,
                });
                const elements: Term[] = [];
                for (let i = 0; i < count && offset < bytes.length; i += 1) {
                    elements.push(yield* parseTerm(depth + 1));
                }
                yield* emit(4, "Parse the remaining term as the list tail.", { tag, depth });
                const tail = yield* parseTerm(depth + 1);
                return { kind: "list", elements, tail };
            }
            case 106: {
                yield* emit(4, "NIL_EXT closes the list with an empty tail.", { tag });
                return { kind: "atom", value: "nil" };
            }
            case 116: {
                const arity = readUint(4);
                yield* emit(3, `Map tag with ${arity} pair(s): parse each key and value.`, {
                    tag,
                    arity,
                });
                const pairs: Array<{ key: Term; value: Term }> = [];
                for (let i = 0; i < arity && offset < bytes.length; i += 1) {
                    const key = yield* parseTerm(depth + 1);
                    const value = yield* parseTerm(depth + 1);
                    pairs.push({ key, value });
                }
                return { kind: "map", pairs };
            }
            default: {
                yield* emit(1, `Unknown tag ${tag}; stop parsing here.`, { tag, stop: true });
                return { kind: "unknown", tag };
            }
        }
    }

    yield {
        stepNumber: step,
        entities: byteEntities(bytes, 0),
        edges: [],
        description: `Parse ${bytes.length} byte(s) of the Erlang External Term Format.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { offset: 0, bytes: bytes.length },
    };
    step += 1;

    const version = readByte();
    if (version !== 131) {
        yield {
            stepNumber: step,
            entities: byteEntities(bytes, offset),
            edges: [],
            description: `Expected version byte 131, found ${version}; nothing to parse.`,
            codeLineNumber: 0,
            layout: "text",
            meta: { offset, version },
        };
        return;
    }

    yield {
        stepNumber: step,
        entities: byteEntities(bytes, offset),
        edges: [],
        description: "Version byte 131 confirms an Erlang term stream.",
        codeLineNumber: 0,
        layout: "text",
        meta: { offset, version },
    };
    step += 1;

    const term = yield* parseTerm(0);

    yield {
        stepNumber: step,
        entities: byteEntities(bytes, offset),
        edges: [],
        description: truncated
            ? `Input ended early; best-effort term ${showTerm(term)} at offset ${offset}.`
            : `Done: parsed ${showTerm(term)} in ${offset} byte(s).`,
        codeLineNumber: 5,
        layout: "text",
        meta: { offset, term: showTerm(term), truncated },
    };
}

/** A tuple, integer, atom, binary, list, and map, encoded by hand. */
const DEFAULT_BYTES = [
    131, 104, 6, 119, 5, 112, 111, 105, 110, 116, 98, 0, 15, 66, 64, 104, 2, 97, 1, 97, 2, 108, 0,
    0, 0, 2, 119, 1, 97, 119, 1, 98, 106, 109, 0, 0, 0, 2, 104, 105, 116, 0, 0, 0, 1, 119, 1, 120,
    97, 10,
];

/** The Erlang External Term Format parsing module. */
const module: AlgorithmModule = {
    id: "erlang-term-format-parsing",
    name: "Erlang External Term Format",
    category: "string",
    complexity: { time: "O(n)", space: "O(depth)" },
    defaultInput: { bytes: DEFAULT_BYTES },
    visualType: "text",
    run,
    pseudocode: [
        "read version byte 131 and start at offset one",
        "read one tag byte and dispatch on it",
        "integer, float, atom, string, or binary: read the payload",
        "tuple, list, or map: read the arity, then parse that many elements",
        "list tail or NIL: parse the remaining term after the elements",
        "done: return the term and the final offset",
    ],
    education: {
        intuition:
            "ETF is a tagged tree format. The first byte announces the version, and every value after it begins with a tag that says what kind of value follows and how to read its payload. Fixed-width fields are big-endian, variable-width fields carry an explicit length or arity, and compound values simply contain more terms. A recursive descent parser that reads a tag and then recurses on the payload handles the whole format.",
        invariants: [
            "The parser offset only moves forward, one consumed byte at a time.",
            "Every length or arity read from the input is a bound on how many further terms or bytes are expected.",
            "A decoded compound term contains exactly the elements announced by its arity.",
        ],
        correctness:
            "Each tag case reads exactly the fields that the specification assigns to it and returns the corresponding term. Because compound cases recurse once per announced element, the assembled tree mirrors the nested byte structure. Bounds checks stop the parser when the input ends early or an arity exceeds the remaining bytes, so malformed input yields a partial term instead of an exception.",
        complexityRationale:
            "Every byte is consumed exactly once by a read operation, so the total work is linear in the input size. The recursion depth bounds the parser stack, and the decoded term stores one node per parsed value.",
        uses: [
            "Erlang and Elixir node-to-node communication",
            "Reading and writing .term files and distributed caches",
            "Interoperating with BEAM-based systems from other languages",
        ],
        references: [
            "Erlang/OTP documentation, External Term Format",
            "Armstrong, Programming Erlang: Software for a Concurrent World",
        ],
        workedExample:
            "The bytes 131,104,2,97,1,97,2 begin with version 131, then SMALL_TUPLE_EXT with arity 2, then two SMALL_INTEGER_EXT values 1 and 2, so the term is {1,2}.",
    },
};

export default module;
