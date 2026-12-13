/**
 * netstring.ts – Netstring framing parser
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A netstring is a self-delimiting byte string written as
 * `length:payload,` – the decimal byte count, a colon, exactly that many
 * payload bytes, and a trailing comma. Concatenating netstrings is therefore
 * unambiguous, which makes the format popular for simple wire protocols. This
 * module parses a stream of netstrings one at a time, checks the length
 * against the payload actually present, and rejects leading zeros or a missing
 * terminator.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – each character is consumed once
 *   Space: O(n) for the payloads
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Consumed characters are GREY (visited).
 *   - The length digits, payload, or comma under inspection are YELLOW.
 *   - A malformed field is RED (error), and recorded payloads are GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The length prefix makes the payload self-delimiting, so the payload may
 *     itself contain colons and commas.
 *   - Leading zeros are rejected so every netstring has one encoding.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * Build the frame entities with per-character states.
 *
 * @param text The input text.
 * @param states Index → state overrides.
 * @returns Character entities for the text layout.
 */
function makeView(text: string, states: Map<number, EntityState>): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

/**
 * The netstring parser generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "5:hello,3:abc,";
    const length = text.length;

    let step = 0;
    let position = 0;
    let error = "";
    const payloads: string[] = [];

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeView(text, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { payloads: payloads.slice(), position, error, ...extra },
    });

    const consumed = (until: number): Map<number, EntityState> => {
        const states = new Map<number, EntityState>();
        for (let i = 0; i < until; i += 1) states.set(i, "visited");
        return states;
    };

    const range = (base: Map<number, EntityState>, from: number, to: number, state: EntityState): Map<number, EntityState> => {
        const states = new Map(base);
        for (let i = from; i < to; i += 1) states.set(i, state);
        return states;
    };

    yield frame(new Map(), "Start at the first character with an empty payload list.", 0);

    while (position < length && error === "") {
        const digitsStart = position;
        while (position < length && text[position]! >= "0" && text[position]! <= "9") position += 1;
        const digits = text.slice(digitsStart, position);
        const lengthStates = range(consumed(digitsStart), digitsStart, position, "comparing");
        yield frame(lengthStates, `Read the length digits "${digits}".`, 1, { digits });

        if (digits.length === 0 || position >= length || text[position] !== ":") {
            error = "expected a decimal length followed by \":\"";
            yield frame(range(lengthStates, digitsStart, Math.min(position + 1, length), "error"), `Reject: ${error}.`, 2);
            break;
        }
        if (digits.length > 1 && digits[0] === "0") {
            error = "leading zeros are not allowed";
            yield frame(range(lengthStates, digitsStart, position, "error"), `Reject: ${error}.`, 2);
            break;
        }
        yield frame(lengthStates, `Length ${digits} is canonical and followed by ":".`, 2, { digits });

        const size = Number(digits);
        const colon = position;
        position += 1;

        const payloadStart = position;
        const payloadEnd = Math.min(length, payloadStart + size);
        const payload = text.slice(payloadStart, payloadEnd);
        position = payloadEnd;
        const payloadStates = range(consumed(colon + 1), payloadStart, payloadEnd, "highlight");
        yield frame(payloadStates, `Read ${payload.length} payload character(s).`, 3, { size, payload });

        if (payload.length !== size) {
            error = `payload is ${payload.length} character(s), expected ${size}`;
            yield frame(range(payloadStates, payloadStart, payloadEnd, "error"), `Reject: ${error}.`, 4);
            break;
        }
        yield frame(payloadStates, `The payload length matches the prefix ${size}.`, 4, { size, payload });

        if (position >= length || text[position] !== ",") {
            error = "missing the trailing comma";
            yield frame(range(consumed(position), position, Math.min(position + 1, length), "error"), `Reject: ${error}.`, 5);
            break;
        }
        const commaStates = range(consumed(position + 1), position, position + 1, "sorted");
        yield frame(commaStates, "The trailing comma is present.", 5);

        position += 1;
        payloads.push(payload);
        yield frame(consumed(position), `Record "${payload}"; continue at the next netstring.`, 6, {
            payload,
            count: payloads.length,
        });
    }

    yield frame(
        consumed(position),
        error === ""
            ? `Done: parsed ${payloads.length} netstring(s).`
            : `Done with an error: ${error}.`,
        7,
        { count: payloads.length, ok: error === "" },
    );
}

/** The netstring module, registered with the engine. */
const module: AlgorithmModule = {
    id: "netstring",
    name: "Netstring Framing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "5:hello,3:abc," },
    visualType: "text",
    run,
    pseudocode: [
        "start at the first character with an empty payload list",
        "read decimal length digits up to \":\"",
        "reject leading zeros or a missing \":\"",
        "read exactly that many payload characters",
        "reject a payload shorter than the stated length",
        "require the trailing \",\"",
        "record the payload and continue at the next netstring",
        "done: report every payload in order",
    ],
    education: {
        intuition:
            "A netstring states its own size before showing its contents. Once you have read the length and the colon, you can jump ahead exactly that many characters without scanning for a delimiter, which is why the payload is free to contain colons and commas of its own.",
        invariants: [
            "Position always marks the first character of the next netstring, or the end of input.",
            "Every recorded payload has exactly the length announced by its prefix.",
            "A length with a leading zero is rejected, so each payload has one valid encoding.",
        ],
        correctness:
            "The parser reads a maximal run of digits, requires a colon, and interprets the run as the payload size. Because the size is known, the next size characters are the payload by definition, and comparing the count actually available against the prefix detects truncation. Requiring the comma confirms the frame boundary. Each iteration consumes one complete netstring and advances position past it, so the recorded list is exactly the concatenation of the input's netstrings.",
        complexityRationale:
            "Every character belongs to at most one length field, payload, or comma, and position only moves forward, so the total work is linear. Storing the payloads copies the input once.",
        uses: [
            "Simple length-prefixed wire protocols",
            "Streaming message framing where payloads hold arbitrary bytes",
            "Teaching self-delimiting formats and canonical encodings",
        ],
        references: [
            "Bernstein, netstrings, cr.yp.to/proto/netstrings.txt",
            "Tanenbaum and Wetherall, Computer Networks (framing chapter)",
        ],
        workedExample:
            "\"5:hello,\" announces five bytes, reads \"hello\", and sees the comma. A second netstring \"3:abc,\" follows immediately. The payload of \"13:3:abc,4:defg,,\" is itself two netstrings, which shows why the length prefix is useful.",
    },
};

export default module;
