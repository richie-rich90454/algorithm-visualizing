/**
 * http-header-parser.ts - Parse an HTTP request line and its header block.
 *
 * An HTTP message starts with a request line (method, target, version)
 * followed by "Name: value" lines and ends at the first empty line. Field
 * names are case-insensitive, optional whitespace around the value is not
 * significant, and a line beginning with a space or tab continues the
 * previous value (obs-fold). This module walks the raw text once and returns
 * the request parts plus a list of lowercased name/value pairs.
 *
 *   Time:  O(n) for n characters
 *   Space: O(h) for h header entries
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

interface Event {
    pos: number;
    codeLine: number;
    description: string;
}

interface HttpOutcome {
    events: Event[];
    method: string;
    target: string;
    version: string;
    headers: Array<[string, string]>;
    errorAt: number;
}

const MAX_EVENTS = 200;
const DEFAULT_TEXT =
    "GET /index.html HTTP/1.1\r\nHost: example.com\r\nAccept: text/html\r\nAccept: application/json\r\nX-Trace:   abc123\r\n  def456\r\n\r\n";

function parseHttp(text: string): HttpOutcome {
    const events: Event[] = [];
    const headers: Array<[string, string]> = [];
    let pos = 0;
    let errorAt = -1;
    let method = "";
    let target = "";
    let version = "";

    const record = (codeLine: number, description: string): void => {
        if (events.length < MAX_EVENTS) events.push({ pos, codeLine, description });
    };
    const readLine = (): string => {
        const start = pos;
        while (pos < text.length && text[pos] !== "\n") pos += 1;
        let line = text.slice(start, pos);
        if (line.endsWith("\r")) line = line.slice(0, -1);
        if (pos < text.length) pos += 1;
        return line;
    };

    record(0, "Begin with an empty header list.");
    const requestLine = readLine();
    const request = /^(\S+)\s+(\S+)\s+(\S+)$/.exec(requestLine.trim());
    if (request) {
        method = request[1] as string;
        target = request[2] as string;
        version = request[3] as string;
        record(1, `Request line: ${method} ${target} ${version}.`);
    } else {
        errorAt = 0;
        record(1, "Malformed request line.");
    }

    while (pos < text.length) {
        record(2, "Continue while header characters remain.");
        const start = pos;
        const line = readLine();
        if (line === "") {
            record(7, "The blank line ends the header block.");
            break;
        }
        if (line.startsWith(" ") || line.startsWith("\t")) {
            record(5, "Continuation line: append it to the previous value.");
            if (headers.length > 0) {
                const last = headers[headers.length - 1] as [string, string];
                last[1] = `${last[1]} ${line.trim()}`.trim();
            } else {
                if (errorAt < 0) errorAt = start;
            }
            continue;
        }
        const colon = line.indexOf(":");
        if (colon < 0) {
            if (errorAt < 0) errorAt = start;
            record(3, "Missing ':' in a header line.");
            break;
        }
        const name = line.slice(0, colon).trim();
        record(3, `Read header name "${name}".`);
        const value = line.slice(colon + 1).trim();
        record(4, `Skip ':' and trim the value of "${name}".`);
        headers.push([name.toLowerCase(), value]);
        record(6, `Append ${name.toLowerCase()}: ${value}.`);
    }

    record(8, `Done: ${headers.length} header(s).`);
    return { events, method, target, version, headers, errorAt };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = (typeof task.text === "string" ? task.text : DEFAULT_TEXT).slice(0, 400);
    const outcome = parseHttp(text);

    let step = 0;
    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = makeCharacters(text, "http").map((entity) => {
            const index = Number(entity.metadata["index"]);
            return { ...entity, state: states.get(index) ?? "idle" };
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta: { headers: outcome.headers.length, valid: outcome.errorAt < 0, ...meta },
        };
    };

    yield frame(new Map(), `Parse an HTTP message of ${text.length} characters.`, 0);
    step += 1;

    for (const event of outcome.events) {
        const states = new Map<number, EntityState>();
        for (let i = 0; i < event.pos; i += 1) states.set(i, "sorted");
        if (event.pos < text.length)
            states.set(event.pos, event.codeLine === 8 ? "sorted" : "comparing");
        yield frame(states, event.description, event.codeLine, { pos: event.pos });
        step += 1;
    }

    const done = new Map<number, EntityState>();
    for (let i = 0; i < text.length; i += 1) done.set(i, "sorted");
    const headerMeta: MetaValue[] = outcome.headers.map(([name, value]) => [name, value]);
    yield frame(done, "HTTP message parsed.", 8, {
        method: outcome.method,
        target: outcome.target,
        version: outcome.version,
        headerList: headerMeta,
        errorAt: outcome.errorAt,
    });
}

const module: AlgorithmModule = {
    id: "http-header-parser",
    name: "HTTP Header Parser",
    category: "string",
    complexity: { time: "O(n)", space: "O(h)" },
    defaultInput: { text: DEFAULT_TEXT },
    visualType: "text",
    run,
    pseudocode: [
        "pos ← 0; headers ← []",
        "read the request line: method, target, and version",
        "while characters remain before the blank line:",
        "read the header name up to ':'",
        "skip ':' and trim spaces and tabs from the value",
        "if the line starts with a space or tab, append it to the previous value",
        "append (lowercased name, value) to the header list",
        "stop at the blank line",
        "done: return the request line and the headers",
    ],
    education: {
        intuition:
            "An HTTP message is a first line describing the request, then a series of field lines, then an empty line. Parsing is mostly careful line handling: split at the colon, trim the value, lowercase the name, and glue continuation lines onto the field above them.",
        invariants: [
            "Every header entry has a lowercase name and a value without leading or trailing whitespace.",
            "A continuation line never starts a new entry; it only extends the previous one.",
            "pos only moves forward, so the loop always terminates.",
        ],
        correctness:
            "The request line is matched against the three-token shape method, target, version. Each following nonempty line is classified before it is consumed: a leading space or tab folds into the last entry, otherwise the text before the first colon is the name and the remainder is the value. The first empty line stops the scan, so only the header block is read. Malformed lines record an error position but never throw.",
        complexityRationale:
            "Every character belongs to exactly one line and is examined once while the line is sliced, so the total work is O(n). The header list stores one entry per field, giving O(h) space; folded lines grow an existing entry rather than adding a new one.",
        uses: [
            "Inspecting requests and responses in a proxy or server",
            "Extracting content type, authentication, or caching fields",
            "Teaching line-based protocol parsing",
        ],
        references: [
            "Fielding and Reschke, RFC 7230: HTTP/1.1 Message Syntax and Routing, 2014",
            "Berners-Lee, Fielding, and Frystyk, RFC 1945: HTTP/1.0, 1996",
        ],
        workedExample:
            "For 'Accept: text/html' the name is Accept and the value is text/html, stored as accept: text/html. A following line '  application/json' would fold into that same value.",
    },
};

export default module;
