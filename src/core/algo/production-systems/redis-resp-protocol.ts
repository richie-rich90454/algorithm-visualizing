/**
 * redis-resp-protocol.ts - Redis RESP2 Wire Protocol Parsing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * RESP is a typed, line-oriented protocol:
 *
 *     *3\r\n$3\r\nSET\r\n$3\r\nkey\r\n$5\r\nvalue\r\n
 *
 * The first byte selects the type: `+` simple string, `-` error, `:` integer,
 * `$` bulk string, and `*` array. A header line ends at CRLF. Bulk strings then
 * carry an exact number of bytes plus CRLF, and arrays carry a declared number
 * of nested values. This module decodes one RESP value recursively.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - each byte is visited once
 *   Space: O(n) - the decoded tree and the character display
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The raw protocol text is drawn as character boxes.
 *   - The range just parsed is PINK (highlight).
 *   - Bytes before the cursor are GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type RespValue = string | number | null | RespValue[];

interface Event {
    line: number;
    description: string;
    start: number;
    end: number;
}

const DEFAULT_TEXT = "*3\r\n$3\r\nSET\r\n$3\r\nkey\r\n$5\r\nvalue\r\n";

function makeChars(text: string, states: Map<number, EntityState>): VisualEntity[] {
    return [...text].map((char, index) => ({
        id: `char-${index}`,
        type: "character" as const,
        label: char,
        value: char,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function readLine(text: string, start: number): { line: string; next: number } | null {
    const end = text.indexOf("\r\n", start);
    if (end < 0) return null;
    return { line: text.slice(start, end), next: end + 2 };
}

function parseValue(
    text: string,
    start: number,
    events: Event[],
): { value: RespValue; next: number } | null {
    if (start >= text.length) return null;
    const type = text[start] as string;
    events.push({
        line: 0,
        description: `Dispatch on '${type}' at offset ${start}.`,
        start,
        end: start + 1,
    });
    const header = readLine(text, start + 1);
    if (!header) return null;

    if (type === "+" || type === "-" || type === ":") {
        const value =
            type === ":"
                ? Number(header.line)
                : type === "-"
                  ? `(error) ${header.line}`
                  : header.line;
        events.push({
            line: 3,
            description: `Read the ${header.line.length}-byte header line and CRLF.`,
            start: start + 1,
            end: header.next,
        });
        events.push({
            line: 5,
            description: `Advance cursor to ${header.next}.`,
            start: header.next,
            end: header.next,
        });
        return { value, next: header.next };
    }

    if (type === "$") {
        const length = Number(header.line);
        events.push({
            line: 2,
            description: `Bulk header declares ${length} byte(s).`,
            start,
            end: header.next,
        });
        if (length < 0) {
            events.push({
                line: 5,
                description: `Null bulk string; advance to ${header.next}.`,
                start: header.next,
                end: header.next,
            });
            return { value: null, next: header.next };
        }
        const end = header.next + length;
        if (end + 2 > text.length) return null;
        events.push({
            line: 3,
            description: `Read ${length} byte(s) plus the CRLF terminator.`,
            start: header.next,
            end: end + 2,
        });
        events.push({
            line: 5,
            description: `Advance cursor to ${end + 2}.`,
            start: end + 2,
            end: end + 2,
        });
        return { value: text.slice(header.next, end), next: end + 2 };
    }

    if (type === "*") {
        const count = Number(header.line);
        events.push({
            line: 1,
            description: `Array header declares ${count} element(s).`,
            start,
            end: header.next,
        });
        if (count < 0) {
            events.push({
                line: 5,
                description: `Null array; advance to ${header.next}.`,
                start: header.next,
                end: header.next,
            });
            return { value: null, next: header.next };
        }
        const items: RespValue[] = [];
        let cursor = header.next;
        for (let i = 0; i < count; i += 1) {
            const child = parseValue(text, cursor, events);
            if (!child) return null;
            items.push(child.value);
            cursor = child.next;
            events.push({
                line: 4,
                description: `Append element ${i + 1} to the array.`,
                start: cursor,
                end: cursor,
            });
            events.push({
                line: 5,
                description: `Advance cursor to ${cursor}.`,
                start: cursor,
                end: cursor,
            });
        }
        return { value: items, next: cursor };
    }

    return null;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : DEFAULT_TEXT;

    const events: Event[] = [];
    const parsed = parseValue(text, 0, events);
    const tree: RespValue = parsed?.value ?? null;
    const cursor = parsed?.next ?? 0;

    let step = 0;
    for (const event of events) {
        const states = new Map<number, EntityState>();
        for (let i = 0; i < text.length; i += 1) {
            if (i < event.start) states.set(i, "sorted");
            else if (i >= event.start && i < event.end) states.set(i, "highlight");
        }
        yield {
            stepNumber: step,
            entities: makeChars(text, states),
            edges: [],
            description: event.description,
            codeLineNumber: event.line,
            layout: "text",
            meta: {
                offset: event.start,
                cursor,
                tree: event === events[events.length - 1] ? (tree as unknown as MetaValue) : null,
            },
        };
        step += 1;
    }

    const states = new Map<number, EntityState>();
    for (let i = 0; i < text.length; i += 1) states.set(i, i < cursor ? "sorted" : "idle");
    yield {
        stepNumber: step,
        entities: makeChars(text, states),
        edges: [],
        description: `Done: decoded ${JSON.stringify(tree)} and consumed ${cursor} of ${text.length} byte(s).`,
        codeLineNumber: 6,
        layout: "text",
        meta: { offset: cursor, cursor, tree: tree as unknown as MetaValue },
    };
}

const module: AlgorithmModule = {
    id: "redis-resp-protocol",
    name: "Redis RESP Protocol",
    category: "production-systems",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: DEFAULT_TEXT },
    visualType: "text",
    run,
    pseudocode: [
        "read the first byte and dispatch on the RESP type",
        "for an array header, parse the element count",
        "for a bulk string header, parse the byte length",
        "read exactly the declared bytes followed by CRLF",
        "parse each nested element recursively",
        "advance the cursor past the parsed value",
        "return the decoded value tree",
    ],
    education: {
        intuition:
            "RESP is self-describing: one type byte tells the parser what header line follows, and the header says either how many bytes to read or how many nested values to parse. Because every value returns its own end offset, the parser can recurse and simply continue where the previous value stopped.",
        invariants: [
            "Every header line ends at CRLF.",
            "A bulk string consumes exactly its declared length plus two terminator bytes.",
            "An array consumes exactly its declared number of child values.",
            "The cursor never moves backward and never exceeds the input length.",
        ],
        correctness:
            "Each branch reads its header, computes the exact end of the value, and returns that end as the next cursor. For a bulk string the slice from the cursor to cursor plus length is exactly the payload, because the following two bytes are the terminator. For an array the loop parses exactly the declared number of children, each of which advances the cursor by its own exact size, so the final cursor is the end of the whole array. This is the recursive structure that Redis defines for RESP2.",
        complexityRationale:
            "Every byte belongs to exactly one header or payload and is read once, so the total time is linear in the message length. The decoded tree and the character display each use O(n) space.",
        uses: [
            "Writing Redis clients and proxies",
            "Debugging command streams with a protocol decoder",
            "Teaching typed, length-prefixed protocols",
        ],
        references: [
            "Redis, Redis Serialization Protocol Specification, redis.io",
            "Carlson, Redis in Action, Manning, 2013",
        ],
        workedExample:
            "The text *3 CRLF $3 CRLF SET CRLF $3 CRLF key CRLF $5 CRLF value CRLF starts with an array of three elements. Each element is a bulk string with its own length, so the decoded tree is [SET, key, value] and the cursor ends at the last CRLF.",
    },
};

export default module;
