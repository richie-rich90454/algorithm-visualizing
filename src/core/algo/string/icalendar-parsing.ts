/**
 * icalendar-parsing.ts - iCalendar (RFC 5545) content-line parsing.
 *
 * iCalendar text is a sequence of content lines. A line may be folded across
 * several physical lines: a CRLF followed by a space or tab continues the
 * previous line. After unfolding, each content line has the shape
 *
 *     name *(";" parameter) ":" value
 *
 * and BEGIN / END lines nest components such as VCALENDAR and VEVENT.
 *
 *   Time:  O(n) for n characters of input
 *   Space: O(n) for the unfolded lines and parsed properties
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Property {
    line: string;
    name: string;
    params: Record<string, string>;
    value: string;
    component: string;
}

function cell(
    row: number,
    col: number,
    label: string,
    state: EntityState = "idle",
    value: string = label,
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

const DEFAULT_TEXT = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "BEGIN:VEVENT",
    "UID:123",
    "DTSTART;TZID=America/New_York:20260101T090000",
    "SUMMARY:Team ",
    " planning",
    "END:VEVENT",
    "END:VCALENDAR",
].join("\r\n");

function readText(input: unknown): string {
    const task = (input as { text?: unknown } | null) ?? {};
    return typeof task.text === "string" ? task.text : DEFAULT_TEXT;
}

/** Index of the first colon outside double quotes, or -1. */
function valueColon(line: string): number {
    let quoted = false;
    for (let index = 0; index < line.length; index += 1) {
        const char = line[index];
        if (char === '"') quoted = !quoted;
        else if (char === ":" && !quoted) return index;
    }
    return -1;
}

function splitOutsideQuotes(text: string, separator: string): string[] {
    const parts: string[] = [];
    let current = "";
    let quoted = false;
    for (const char of text) {
        if (char === '"') quoted = !quoted;
        if (char === separator && !quoted) {
            parts.push(current);
            current = "";
        } else {
            current += char;
        }
    }
    parts.push(current);
    return parts;
}

function parseLine(line: string, component: string): Property {
    const colon = valueColon(line);
    const head = colon >= 0 ? line.slice(0, colon) : line;
    const value = colon >= 0 ? line.slice(colon + 1) : "";
    const [name = "", ...rawParams] = splitOutsideQuotes(head, ";");
    const params: Record<string, string> = {};
    for (const raw of rawParams) {
        const equals = raw.indexOf("=");
        if (equals > 0) params[raw.slice(0, equals).toUpperCase()] = raw.slice(equals + 1);
    }
    return { line, name: name.toUpperCase(), params, value, component };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const text = readText(input);
    const physical = text.split(/\r\n|\n|\r/);
    const unfolded: string[] = [];
    let step = 0;
    let current = -1;
    const properties: Property[] = [];
    const stack: string[] = [];
    let lastProperty: Property | null = null;

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        unfolded.forEach((line, index) => {
            const state: EntityState =
                index === current ? "comparing" : index < current ? "sorted" : "idle";
            entities.push(cell(0, index, line, state));
        });
        stack.forEach((name, index) => {
            entities.push(cell(1, index, name, index === stack.length - 1 ? "active" : "sorted"));
        });
        if (lastProperty) {
            entities.push(cell(2, 0, lastProperty.name, "highlight", lastProperty.name));
            entities.push(cell(2, 1, lastProperty.value, "highlight", lastProperty.value));
        }
        if (entities.length === 0)
            entities.push(cell(3, 0, `${physical.length} physical lines`, "idle"));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                lines: unfolded.length,
                properties: properties.length,
                component: stack[stack.length - 1] ?? "",
                ...meta,
            },
        };
    };

    yield frame(`Split the text into ${physical.length} physical lines.`, 0, {
        physical: physical.length,
    });
    step += 1;

    for (const line of physical) {
        if ((line.startsWith(" ") || line.startsWith("\t")) && unfolded.length > 0) {
            unfolded[unfolded.length - 1] =
                `${unfolded[unfolded.length - 1] ?? ""}${line.slice(1)}`;
            current = unfolded.length - 1;
            yield frame("A leading space or tab continues the previous line, so join it.", 1);
            step += 1;
        } else {
            unfolded.push(line);
        }
    }

    for (let index = 0; index < unfolded.length; index += 1) {
        current = index;
        const line = unfolded[index] ?? "";
        yield frame(`Take content line ${index + 1}.`, 3);
        step += 1;

        const colon = valueColon(line);
        const head = colon >= 0 ? line.slice(0, colon) : line;
        const name = (head.split(";")[0] ?? "").toUpperCase();

        if (name === "BEGIN") {
            stack.push(colon >= 0 ? line.slice(colon + 1).toUpperCase() : "");
            yield frame(`BEGIN opens component ${stack[stack.length - 1] ?? ""}.`, 2);
            step += 1;
            continue;
        }
        if (name === "END") {
            const closed = stack.pop() ?? "";
            yield frame(`END closes component ${closed}.`, 2);
            step += 1;
            continue;
        }

        yield frame(`The property name is ${name}.`, 4);
        step += 1;

        const parsed = parseLine(line, stack[stack.length - 1] ?? "");
        if (Object.keys(parsed.params).length > 0) {
            yield frame(
                `Parse parameters ${Object.entries(parsed.params)
                    .map(([k, v]) => `${k}=${v}`)
                    .join(", ")}.`,
                5,
            );
            step += 1;
        }

        yield frame(`The value after the first colon is "${parsed.value}".`, 6);
        step += 1;

        properties.push(parsed);
        lastProperty = parsed;
        yield frame(`Record ${parsed.name} under ${parsed.component || "(none)"}.`, 4, {
            name: parsed.name,
            value: parsed.value,
        });
        step += 1;
    }

    yield frame(
        `Done: parsed ${properties.length} properties into ${new Set(properties.map((p) => p.component)).size} components.`,
        7,
        {
            summary: properties
                .map((property) => `${property.component}:${property.name}=${property.value}`)
                .join("|"),
        },
    );
}

const module: AlgorithmModule = {
    id: "icalendar-parsing",
    name: "iCalendar Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: DEFAULT_TEXT },
    visualType: "grid",
    run,
    pseudocode: [
        "lines ← split the text on CRLF, LF, or CR",
        "join a line into the previous one when it starts with a space or tab",
        "push BEGIN names and pop END names on a component stack",
        "for each unfolded line:",
        'read the property name up to ";" or ":"',
        'parse each ";name=value" parameter',
        'take the text after the first ":" as the value',
        "done: every property is grouped under its component",
    ],
    education: {
        intuition:
            "iCalendar is a line-oriented text format for calendars. Long values may be folded across several physical lines, so the first job is to unfold them by removing each line break plus the single space or tab that follows. The second job is to split each content line into a property name, optional parameters, and a value, while BEGIN and END lines maintain a stack of nested components.",
        invariants: [
            "Unfolding never changes the logical content, only the physical line breaks.",
            "Every content line has exactly one unquoted colon separating the head from the value.",
            "The component stack is balanced: each END matches the most recent BEGIN.",
        ],
        correctness:
            "Joining fold continuations restores the original logical lines. Splitting on the first unquoted colon gives the property head and value, and splitting the head on semicolons gives the name and parameters. Because BEGIN pushes and END pops the same stack, each parsed property is attributed to the component that lexically contains it.",
        complexityRationale:
            "Unfolding and parsing each scan their input once, so the work is linear in the number of characters. The unfolded text and the parsed properties together use space proportional to the input.",
        uses: [
            "Calendar import and export (events, tasks, free-busy data)",
            "Groupware and scheduling servers",
            "Validating or normalizing feeds before storage",
        ],
        references: [
            "RFC 5545, Internet Calendaring and Scheduling Core Object Specification (iCalendar)",
            "Dawson and Stenerson, RFC 2445, the original iCalendar specification",
        ],
        workedExample:
            'The folded lines "SUMMARY:Team" and " planning" unfold to "SUMMARY:Team planning", whose name is SUMMARY and whose value is "Team planning".',
    },
};

export default module;
