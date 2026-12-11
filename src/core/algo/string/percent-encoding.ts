/**
 * percent-encoding.ts - Percent-encoding of UTF-8 bytes (RFC 3986).
 *
 * Percent-encoding makes arbitrary bytes safe inside a URI. A byte that is an
 * unreserved character is written as itself; every other byte becomes a
 * percent sign followed by two uppercase hexadecimal digits. Because the input
 * is first encoded as UTF-8, non-ASCII text is handled byte by byte.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n bytes
 *   Space: O(n) for the encoded text
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

const UNRESERVED = /^[A-Za-z0-9\-._~]$/;

function hex(value: number): string {
    return value.toString(16).toUpperCase().padStart(2, "0");
}

function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

function settled(text: string): Map<number, EntityState> {
    const states = new Map<number, EntityState>();
    for (let index = 0; index < text.length; index += 1) {
        states.set(index, index === text.length - 1 ? "comparing" : "sorted");
    }
    return states;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "a b&c/é";
    const bytes = Array.from(new TextEncoder().encode(text));
    let output = "";
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeText(
            output.length > 0 ? output : text,
            output.length > 0 ? settled(output) : new Map(),
        ),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { bytes: bytes.slice(), output, ...meta },
    });

    yield frame(`Percent-encode "${text}" (${bytes.length} UTF-8 byte(s)).`, 0);
    step += 1;

    for (let index = 0; index < bytes.length; index += 1) {
        const byte = bytes[index] ?? 0;
        const char = String.fromCharCode(byte);
        yield frame(`Take byte ${hex(byte)} at position ${index}.`, 1, { byte, index });
        step += 1;

        if (UNRESERVED.test(char)) {
            output += char;
            yield frame(
                `${hex(byte)} is "${char}", an unreserved character: append it unchanged.`,
                2,
                {
                    byte,
                    index,
                },
            );
        } else {
            const escape = `%${hex(byte)}`;
            output += escape;
            yield frame(`${hex(byte)} is reserved or non-ASCII: append ${escape}.`, 3, {
                byte,
                index,
                escape,
            });
        }
        step += 1;
    }

    yield frame(`Done: "${output}".`, 4, { encoded: output });
}

const module: AlgorithmModule = {
    id: "percent-encoding",
    name: "Percent-Encoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "a b&c/é" },
    visualType: "text",
    run,
    pseudocode: [
        "start with the UTF-8 bytes of the text and an empty output",
        "take the next byte b",
        "if b is a letter, digit, or one of - . _ ~, append its character",
        'otherwise append "%" plus the two uppercase hex digits of b',
        "done: return the encoded text",
    ],
    education: {
        intuition:
            "A URI may only contain a small set of safe characters. Percent-encoding converts everything else into an escape: a percent sign and the byte's hexadecimal value. Working on UTF-8 bytes means any Unicode text can be represented.",
        invariants: [
            "Unreserved bytes A-Z, a-z, 0-9, -, ., _, ~ are copied verbatim.",
            "Every other byte appears as exactly one %XX escape with uppercase hex.",
            "Decoding the output returns the original UTF-8 byte sequence.",
        ],
        correctness:
            "Each byte is classified once. If it is unreserved it is copied, and otherwise it is written as %XX, which uniquely identifies it. A decoder reverses the escapes, concatenates the bytes, and decodes them as UTF-8, recovering the original text.",
        complexityRationale:
            "Each byte is visited once and produces at most three output characters, so time and space are linear in the number of UTF-8 bytes.",
        uses: [
            "Building query strings and path segments for URLs",
            "Form submission with application/x-www-form-urlencoded",
            "Escaping user text inside URIs and HTTP headers",
        ],
        references: [
            "RFC 3986, Uniform Resource Identifier (URI): Generic Syntax, 2005",
            "Berners-Lee, Fielding, and Masinter, section 2.1 on percent-encoding",
            "WHATWG URL Standard, percent-encoded bytes",
        ],
        workedExample:
            'The text "a b" is the bytes 61 20 62. The space 20 is not unreserved, so it becomes %20 and the result is "a%20b". Decoding replaces %20 with a space and returns "a b".',
    },
};

export default module;
