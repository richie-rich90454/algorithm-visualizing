/**
 * syslog-rfc5424-parser.ts - Parse an RFC 5424 syslog record.
 *
 * RFC 5424 messages are a single line with six header fields, an optional
 * structured-data block, and a free-form message:
 *
 *   <PRI>VERSION TIMESTAMP HOSTNAME APP-NAME PROCID MSGID SD MSG
 *
 * PRI packs the facility and severity into one number (facility * 8 + severity).
 * Structured data is either a dash or a sequence of bracketed elements such as
 * [exampleSDID@32473 iut="3" eventSource="Application"]. Inside an element the
 * characters backslash, double quote, and closing bracket are escaped with a
 * backslash.
 *
 *   Time:  O(n) in the length of the message
 *   Space: O(n) for the parsed fields
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface StructuredElement {
    id: string;
    params: Array<[string, string]>;
}

interface SyslogRecord {
    priority: number;
    facility: number;
    severity: number;
    version: number;
    timestamp: string | null;
    hostname: string | null;
    appName: string | null;
    procId: string | null;
    msgId: string | null;
    structuredData: StructuredElement[];
    message: string;
}

function nilValue(token: string): string | null {
    return token === "-" ? null : token;
}

/** Index just past the next space-delimited token, starting at `start`. */
function tokenEnd(text: string, start: number): number {
    let end = start;
    while (end < text.length && text[end] !== " ") end += 1;
    return end;
}

function makeText(
    text: string,
    from: number,
    to: number,
    parsedUntil: number,
): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (index >= from && index < to) state = "comparing";
        else if (index < parsedUntil) state = "sorted";
        return { ...char, state };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { message?: string } | null) ?? {};
    const text =
        typeof task.message === "string"
            ? task.message
            : '<165>1 2003-10-11T22:14:15.003Z mymachine.example.com evntslog - ID47 [exampleSDID@32473 iut="3" eventSource="Application" eventID="1011" note="a \\"quoted\\" value"] An application event log entry.';

    let step = 0;
    const frame = (
        from: number,
        to: number,
        parsedUntil: number,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeText(text, from, to, parsedUntil),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { length: text.length, cursor: to, ...meta },
    });

    const fail = (at: number, why: string): VisualFrame =>
        frame(at, at + 1, at, `Malformed message at character ${at}: ${why}.`, 0, {
            valid: false,
        });

    if (text.length === 0 || text[0] !== "<") {
        yield fail(0, "the priority must start with an opening angle bracket");
        return;
    }
    const close = text.indexOf(">");
    if (close < 0) {
        yield fail(0, "the priority has no closing angle bracket");
        return;
    }
    const priority = Number(text.slice(1, close));
    if (!Number.isInteger(priority) || priority < 0 || priority > 191) {
        yield fail(1, "the priority must be an integer from 0 to 191");
        return;
    }

    yield frame(0, close + 1, close + 1, `Read the priority ${priority} between the angle brackets.`, 0, {
        priority,
    });

    const facility = Math.floor(priority / 8);
    const severity = priority % 8;
    yield frame(0, close + 1, close + 1, `Priority ${priority} splits into facility ${facility} and severity ${severity}.`, 1, {
        priority,
        facility,
        severity,
    });

    let cursor = close + 1;
    const fields: Array<{ key: string; codeLine: number }> = [
        { key: "version", codeLine: 2 },
        { key: "timestamp", codeLine: 2 },
        { key: "hostname", codeLine: 2 },
        { key: "appName", codeLine: 2 },
        { key: "procId", codeLine: 2 },
        { key: "msgId", codeLine: 2 },
    ];
    const raw: Record<string, string> = {};
    for (const field of fields) {
        const end = tokenEnd(text, cursor);
        const token = text.slice(cursor, end);
        if (token.length === 0) {
            yield fail(cursor, `the ${field.key} field is empty`);
            return;
        }
        raw[field.key] = token;
        yield frame(cursor, end, end, `Read ${field.key} = "${token}".`, field.codeLine, {
            field: field.key,
            value: token,
        });
        cursor = end < text.length ? end + 1 : end;
    }

    const version = Number(raw["version"]);
    if (!Number.isInteger(version) || version < 1) {
        yield fail(close + 1, "the version must be a positive integer");
        return;
    }

    if (cursor >= text.length) {
        yield fail(cursor, "the structured-data field is missing");
        return;
    }

    const structuredData: StructuredElement[] = [];
    if (text[cursor] === "-") {
        const end = cursor + 1;
        yield frame(cursor, end, end, "Structured data is nil, written as a dash.", 3, {
            structuredData: 0,
        });
        cursor = end;
    } else {
        while (cursor < text.length && text[cursor] === "[") {
            const elementStart = cursor;
            cursor += 1;
            const idEnd = (() => {
                let i = cursor;
                while (i < text.length && text[i] !== " " && text[i] !== "]") i += 1;
                return i;
            })();
            const id = text.slice(cursor, idEnd);
            cursor = idEnd;
            const params: Array<[string, string]> = [];
            while (cursor < text.length && text[cursor] === " ") {
                cursor += 1;
                const nameEnd = (() => {
                    let i = cursor;
                    while (i < text.length && text[i] !== "=") i += 1;
                    return i;
                })();
                const name = text.slice(cursor, nameEnd);
                cursor = nameEnd + 1;
                if (text[cursor] !== '"') {
                    yield fail(cursor, "a structured-data value must be quoted");
                    return;
                }
                cursor += 1;
                let value = "";
                let closed = false;
                while (cursor < text.length) {
                    const char = text[cursor] as string;
                    if (char === "\\") {
                        const next = text[cursor + 1] ?? "";
                        yield frame(cursor, Math.min(cursor + 2, text.length), cursor + 2, `Escaped "${next}" inside a structured-data value.`, 4, {
                            element: id,
                            param: name,
                        });
                        value += next === "\\" || next === '"' || next === "]" ? next : `\\${next}`;
                        cursor += 2;
                    } else if (char === '"') {
                        cursor += 1;
                        closed = true;
                        break;
                    } else {
                        value += char;
                        cursor += 1;
                    }
                }
                if (!closed) {
                    yield fail(cursor, "the structured-data value is not closed");
                    return;
                }
                params.push([name, value]);
            }
            if (text[cursor] !== "]") {
                yield fail(cursor, "the structured-data element is not closed");
                return;
            }
            cursor += 1;
            structuredData.push({ id, params });
            yield frame(elementStart, cursor, cursor, `Parsed structured-data element ${id} with ${params.length} parameter(s).`, 3, {
                element: id,
                structuredData: structuredData.length,
            });
        }
    }

    const messageStart = cursor < text.length && text[cursor] === " " ? cursor + 1 : cursor;
    const message = text.slice(messageStart);
    yield frame(messageStart, text.length, text.length, `The remaining text is the message: "${message}".`, 5, {
        message,
    });

    const record: SyslogRecord = {
        priority,
        facility,
        severity,
        version,
        timestamp: nilValue(raw["timestamp"] ?? ""),
        hostname: nilValue(raw["hostname"] ?? ""),
        appName: nilValue(raw["appName"] ?? ""),
        procId: nilValue(raw["procId"] ?? ""),
        msgId: nilValue(raw["msgId"] ?? ""),
        structuredData,
        message,
    };

    yield frame(0, text.length, text.length, `Done: facility ${facility}, severity ${severity}, ${structuredData.length} structured-data element(s).`, 6, {
        valid: true,
        record: {
            facility,
            severity,
            version,
            timestamp: record.timestamp ?? "-",
            hostname: record.hostname ?? "-",
            appName: record.appName ?? "-",
            msgId: record.msgId ?? "-",
            structured: structuredData.map(
                (element) =>
                    `${element.id}(${element.params.map(([key, value]) => `${key}=${value}`).join(";")})`,
            ),
            messageLength: message.length,
        },
    });
}

const module: AlgorithmModule = {
    id: "syslog-rfc5424-parser",
    name: "Syslog RFC 5424 Parser",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        message:
            '<165>1 2003-10-11T22:14:15.003Z mymachine.example.com evntslog - ID47 [exampleSDID@32473 iut="3" eventSource="Application" eventID="1011" note="a \\"quoted\\" value"] An application event log entry.',
    },
    visualType: "text",
    run,
    pseudocode: [
        "read the priority number between the angle brackets",
        "split it into facility = priority div 8 and severity = priority mod 8",
        "read version, timestamp, host, application, process, and message id",
        "parse structured data: a dash, or bracketed elements with name=\"value\" parameters",
        "unescape backslash, quote, and closing bracket inside structured data",
        "the text after one space is the free-form message",
        "done: return the record and report any nil field as absent",
    ],
    education: {
        intuition:
            "A syslog line is a fixed header followed by two variable parts. The priority packs two small numbers into one, each header field is a space-delimited token where a dash means absent, structured data is a tiny bracketed mini-language with its own quoting rules, and whatever remains is the human-readable message. Parsing left to right with a cursor keeps all of those pieces in one pass.",
        invariants: [
            "The cursor never moves backward, so every character is examined at most once.",
            "A field is either a token, a dash meaning absent, or a structured-data block.",
            "Inside a quoted structured-data value, a backslash always consumes the next character.",
            "The message begins only after the structured-data block and exactly one separating space.",
        ],
        correctness:
            "The grammar of RFC 5424 is a regular sequence of tokens and bracketed blocks, so a deterministic left-to-right scan that consumes exactly the characters each production allows reconstructs the same field boundaries. The priority arithmetic is the inverse of the sender's packing, facility = PRI div 8 and severity = PRI mod 8, and the escaping rules are undone by dropping the backslash only for the three characters the specification allows to be escaped. The remaining suffix is by definition the message.",
        complexityRationale:
            "Each character is read a constant number of times while advancing the cursor, and each parsed field stores a slice of the input, so both time and space are linear in the message length.",
        uses: [
            "Centralized log collection and log shipping pipelines",
            "Parsing device and daemon logs into searchable fields",
            "Security event ingestion and correlation",
            "Round-tripping structured log records between services",
        ],
        references: [
            "Gerhards, The Syslog Protocol, RFC 5424, IETF (2009)",
            "Lonvick, The BSD Syslog Protocol, RFC 3164, IETF (2001)",
        ],
        workedExample:
            'In <165>1 2003-10-11T22:14:15.003Z host app - ID47 [x@1 note="a \\"b\\""] hello, 165 = 20 * 8 + 5 so the facility is 20 and the severity is 5. The header fields are read one token at a time, the bracketed element x@1 stores note with the unescaped value a "b", and the final word hello is the message.',
    },
};

export default module;
