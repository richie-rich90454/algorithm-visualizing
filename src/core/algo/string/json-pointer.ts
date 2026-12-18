/**
 * json-pointer.ts – JSON Pointer resolution (RFC 6901)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A JSON Pointer is a short path into a JSON document, written as a sequence
 * of reference tokens each prefixed by "/". The empty pointer names the whole
 * document. Inside a token, "~1" stands for "/" and "~0" stands for "~", so a
 * key that contains the separator can still be addressed. Resolution walks
 * the document one token at a time: an object is indexed by key and an array
 * by a decimal index with no leading zeros.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(p + d) – p pointer characters, d document size touched
 *   Space: O(p) for the token list
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pointer text is shown on the left, with the current token YELLOW.
 *   - The resolved path grows on the right in GREEN.
 *   - A failed lookup turns the token RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Unescaping "~1" before "~0" is the classic correctness trap.
 *   - Array indices must be canonical: "0" is valid, "00" and "-" are not.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

type Json = unknown;

const DEFAULT_DOCUMENT = {
    user: {
        name: "Ada",
        tags: ["math", "code"],
    },
    "a/b": [10, 20],
    "m~n": true,
};

/**
 * Build the pointer display with the current token highlighted.
 *
 * @param pointer The raw pointer text.
 * @param tokenStart Start index of the current token, or -1.
 * @param tokenEnd End index of the current token, or -1.
 * @param pathText The resolved path shown after the arrow.
 * @param failed Whether the current token failed.
 * @returns Character entities for the text layout.
 */
function makeView(
    pointer: string,
    tokenStart: number,
    tokenEnd: number,
    pathText: string,
    failed = false,
): VisualEntity[] {
    const display = `${pointer} => ${pathText}`;
    const pathStart = pointer.length + 4;
    return makeCharacters(display).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (index >= tokenStart && index < tokenEnd) {
            state = failed ? "error" : "comparing";
        } else if (index >= pathStart) {
            state = failed ? "error" : "sorted";
        }
        return { ...char, state };
    });
}

/** Decode one reference token: "~1" first, then "~0". */
function unescapeToken(token: string): string {
    return token.replace(/~1/g, "/").replace(/~0/g, "~");
}

/** A canonical array index: "0" or a nonzero digit followed by digits. */
function isArrayIndex(token: string): boolean {
    return /^(0|[1-9][0-9]*)$/.test(token);
}

/**
 * The JSON Pointer generator.
 *
 * @param input `{ document, pointer }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { document?: Json; pointer?: string } | null) ?? {};
    const document = task.document === undefined ? DEFAULT_DOCUMENT : task.document;
    const pointer = (typeof task.pointer === "string" ? task.pointer : "/user/tags/1").slice(
        0,
        400,
    );

    let step = 0;
    const path: string[] = [];

    const frame = (
        pointerText: string,
        start: number,
        end: number,
        failed: boolean,
        description: string,
        codeLineNumber: number,
        value: Json = document,
    ): VisualFrame => {
        const shown = path.length > 0 ? `/${path.join("/")}` : "(document)";
        return {
            stepNumber: step++,
            entities: makeView(pointerText, start, end, failed ? "error" : shown, failed),
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta: {
                pointer,
                path: path.slice(),
                value: JSON.stringify(value) ?? "undefined",
                failed,
            },
        };
    };

    yield frame(pointer, -1, -1, false, `Resolve the pointer "${pointer}" in the document.`, 0);

    // Line 1: the empty-pointer case is checked first.
    if (pointer === "") {
        yield frame(
            pointer,
            -1,
            -1,
            false,
            "The pointer is empty, so it names the whole document.",
            1,
            document,
        );
        yield frame(
            pointer,
            -1,
            -1,
            false,
            "Done: the resolved value is the document itself.",
            8,
            document,
        );
        return;
    }
    yield frame(pointer, -1, -1, false, "The pointer is not empty, so split it into tokens.", 1);

    if (!pointer.startsWith("/")) {
        yield frame(pointer, 0, pointer.length, true, 'A nonempty pointer must start with "/".', 7);
        yield frame(pointer, -1, -1, true, "Done: the pointer is malformed.", 8);
        return;
    }

    const rawTokens = pointer.split("/").slice(1);
    yield frame(
        pointer,
        -1,
        -1,
        false,
        `Split into ${rawTokens.length} token(s): ${rawTokens.join(", ")}.`,
        2,
        document,
    );

    let current: Json = document;
    let searchFrom = 1;

    for (let i = 0; i < rawTokens.length; i += 1) {
        const raw = rawTokens[i] ?? "";
        const start = searchFrom;
        const end = start + raw.length;
        yield frame(pointer, start, end, false, `Token ${i}: "${raw}".`, 3, current);

        const token = unescapeToken(raw);
        yield frame(pointer, start, end, false, `Unescape "${raw}" to "${token}".`, 4, current);

        if (Array.isArray(current)) {
            if (!isArrayIndex(token) || Number(token) >= current.length) {
                yield frame(
                    pointer,
                    start,
                    end,
                    true,
                    `"${token}" is not a valid index into an array of length ${current.length}.`,
                    6,
                    current,
                );
                yield frame(
                    pointer,
                    start,
                    end,
                    true,
                    "Stop: the token does not resolve.",
                    7,
                    current,
                );
                yield frame(pointer, -1, -1, true, "Done: resolution failed.", 8, current);
                return;
            }
            const index = Number(token);
            current = current[index];
            path.push(String(index));
            yield frame(
                pointer,
                start,
                end,
                false,
                `Array index ${index} selects ${JSON.stringify(current)}.`,
                6,
                current,
            );
        } else if (current !== null && typeof current === "object") {
            const record = current as Record<string, Json>;
            if (!Object.prototype.hasOwnProperty.call(record, token)) {
                yield frame(
                    pointer,
                    start,
                    end,
                    true,
                    `The object has no member "${token}".`,
                    5,
                    current,
                );
                yield frame(
                    pointer,
                    start,
                    end,
                    true,
                    "Stop: the token does not resolve.",
                    7,
                    current,
                );
                yield frame(pointer, -1, -1, true, "Done: resolution failed.", 8, current);
                return;
            }
            current = record[token];
            path.push(token);
            yield frame(
                pointer,
                start,
                end,
                false,
                `Member "${token}" selects ${JSON.stringify(current)}.`,
                5,
                current,
            );
        } else {
            yield frame(
                pointer,
                start,
                end,
                true,
                `Cannot index ${JSON.stringify(current)} with "${token}".`,
                7,
                current,
            );
            yield frame(pointer, -1, -1, true, "Done: resolution failed.", 8, current);
            return;
        }

        yield frame(
            pointer,
            start,
            end,
            false,
            `Token "${token}" resolved; continue from the new value.`,
            7,
            current,
        );
        searchFrom = end + 1;
    }

    yield frame(
        pointer,
        -1,
        -1,
        false,
        `Done: the pointer names ${JSON.stringify(current)}.`,
        8,
        current,
    );
}

/** The JSON Pointer module, registered with the engine. */
const module: AlgorithmModule = {
    id: "json-pointer",
    name: "JSON Pointer",
    category: "string",
    complexity: { time: "O(p + d)", space: "O(p)" },
    defaultInput: { document: DEFAULT_DOCUMENT, pointer: "/user/tags/1" },
    visualType: "text",
    run,
    pseudocode: [
        "begin at the whole document and read the pointer text",
        "an empty pointer names the document itself",
        'split the pointer into tokens at each "/"',
        "for each token",
        'unescape "~1" as "/" and "~0" as "~"',
        "if the current value is an object, look up the member with that key",
        "if it is an array, parse the index (no leading zeros) and select that element",
        "stop with an error when the token does not resolve",
        "done: report the resolved value",
    ],
    education: {
        intuition:
            "Think of the pointer as a breadcrumb trail. Each slash introduces one step, and the text between slashes is the key or index to follow. Because keys may contain slashes and tildes, those two characters are escaped inside a token.",
        invariants: [
            "After i tokens, the current value is exactly the document reached by applying the first i tokens.",
            "Every token has been unescaped before it is used as a key.",
            "An array index is accepted only in canonical form and only when it is in range.",
        ],
        correctness:
            "The walk starts at the document, which is the definition for the empty pointer. For a nonempty pointer, the token sequence is exactly the slash-separated remainder. Object lookup uses the unescaped member name and array lookup uses the canonical decimal index, both of which match the RFC's evaluation rules. By induction on the token count, the value after the last token is the referenced value, and any missing member or bad index is reported instead of silently returning something else.",
        complexityRationale:
            "Splitting and unescaping touches each pointer character a constant number of times, and each lookup touches one member or element, so the work is linear in the pointer length plus the part of the document visited. The token list uses space proportional to the pointer.",
        uses: [
            "Addressing parts of a JSON document in APIs",
            "The path field of JSON Patch operations",
            "Relative references inside JSON Schema",
        ],
        references: [
            "RFC 6901, JavaScript Object Notation (JSON) Pointer",
            "RFC 6902, JavaScript Object Notation (JSON) Patch",
        ],
        workedExample:
            'On { user: { name: "Ada", tags: ["math", "code"] } }, the pointer "/user/tags/1" splits into user, tags, 1. The first two tokens are object members, the last is array index 1, so the result is "code".',
    },
};

export default module;
