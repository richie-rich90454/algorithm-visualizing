/**
 * hl7-parsing.ts - Parsing HL7 version 2 messages.
 *
 * HL7 v2 messages are plain text built from segments separated by carriage
 * returns. Each segment starts with a three-letter name and is split by a
 * field separator, and every field can be split again into components,
 * repetitions, and subcomponents. The MSH segment is special: its own
 * characters define all of those separators for the rest of the message, so a
 * parser must read MSH first and then reuse the discovered delimiters.
 *
 *   Time:  O(n) for n characters of input
 *   Space: O(n) for the parsed segments and fields
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface ParsedSegment {
    name: string;
    fields: string[][];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { message?: string } | null) ?? {};
    const message =
        typeof task.message === "string"
            ? task.message
            : "MSH|^~\\&|SENDER|FACILITY|RECEIVER|FAC|202401011200||ADT^A01|MSG0001|P|2.5\rPID|1||12345^^^MRN||Doe^John||19800101|M|||123 Main St^^City^ST^12345";

    const rawSegments = message.split(/\r\n|\r|\n/).filter((segment) => segment.length > 0);
    const parsed: ParsedSegment[] = [];
    let fieldSep = "|";
    let compSep = "^";
    let repSep = "~";
    let escSep = "\\";
    let subSep = "&";
    let step = 0;
    let current = -1;

    const frame = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, string | number | boolean> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        parsed.forEach((segment, segmentIndex) => {
            segment.fields.forEach((components, fieldIndex) => {
                entities.push({
                    id: `seg-${segmentIndex}-${fieldIndex}`,
                    type: "cell",
                    label: components.join(compSep),
                    value: components.join(compSep),
                    state: (segmentIndex === current ? "active" : "sorted") as EntityState,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: segmentIndex, col: fieldIndex },
                });
            });
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                segments: parsed.length,
                fields: parsed.reduce((sum, segment) => sum + segment.fields.length, 0),
                fieldSeparator: fieldSep,
                componentSeparator: compSep,
                repetitionSeparator: repSep,
                escapeSeparator: escSep,
                subcomponentSeparator: subSep,
                ...extra,
            },
        };
    };

    yield frame("Read the message as raw text.", 0);
    step += 1;

    yield frame(`Split on carriage returns: ${rawSegments.length} segment(s).`, 1);
    step += 1;

    for (let segmentIndex = 0; segmentIndex < rawSegments.length; segmentIndex += 1) {
        const segmentText = rawSegments[segmentIndex] ?? "";
        current = segmentIndex;
        const name = segmentText.slice(0, 3);

        yield frame(`Segment ${segmentIndex + 1} starts with ${name}.`, 2);
        step += 1;

        if (name === "MSH") {
            fieldSep = segmentText[3] ?? "|";
            const encoding = segmentText.split(fieldSep)[1] ?? "";
            compSep = encoding[0] ?? "^";
            repSep = encoding[1] ?? "~";
            escSep = encoding[2] ?? "\\";
            subSep = encoding[3] ?? "&";
            yield frame(
                `MSH defines the separators: field ${fieldSep}, component ${compSep}, repetition ${repSep}, escape ${escSep}, subcomponent ${subSep}.`,
                3,
            );
            step += 1;
        }

        const rawFields = segmentText.split(fieldSep);
        yield frame(`Split ${name} into ${rawFields.length} field(s) on ${fieldSep}.`, 4);
        step += 1;

        const fields = rawFields.map((field) => field.split(compSep));
        yield frame(`Split each field into components on ${compSep}.`, 5);
        step += 1;

        parsed.push({ name, fields });
        yield frame(`Record ${name} with ${fields.length} field(s).`, 6);
        step += 1;

        yield frame(
            segmentIndex === rawSegments.length - 1 ? "That was the last segment." : "Continue with the next segment.",
            7,
        );
        step += 1;
    }

    yield frame(`Done: ${parsed.length} segment(s) parsed.`, 8);
}

const module: AlgorithmModule = {
    id: "hl7-parsing",
    name: "HL7 v2 Message Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: {
        message:
            "MSH|^~\\&|SENDER|FACILITY|RECEIVER|FAC|202401011200||ADT^A01|MSG0001|P|2.5\rPID|1||12345^^^MRN||Doe^John||19800101|M|||123 Main St^^City^ST^12345",
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the message as raw text",
        "split on carriage returns to get the segments",
        "take the next segment and read its three-letter name",
        "for MSH, read the field, component, repetition, escape, and subcomponent separators",
        "split the segment into fields on the field separator",
        "split each field into components on the component separator",
        "record the segment as a list of fields",
        "repeat for every segment",
        "done: the message is a list of parsed segments",
    ],
    education: {
        intuition:
            "HL7 v2 is a delimiter-based format rather than a grammar-based one. A message is a list of segments, a segment is a list of fields, and a field is a list of components, with a different delimiter at each level. The clever part is that the first segment advertises its own delimiters, so the parser adapts to messages that use different punctuation.",
        invariants: [
            "The separators are fixed after MSH is processed and apply to every later segment.",
            "Splitting preserves empty fields, so a field's position still identifies it.",
            "Every segment is recorded exactly once, in message order.",
        ],
        correctness:
            "Splitting is the inverse of joining: joining a segment's fields with the field separator reproduces the segment, and joining a field's components with the component separator reproduces the field. Reading the delimiters from MSH before splitting the remaining segments therefore yields the same field boundaries the sender used. The parsed list is consequently a faithful structural view of the message.",
        complexityRationale:
            "Each character is scanned a constant number of times while splitting into segments, fields, and components, so time is linear. The stored fields together hold at most the input text, giving O(n) space.",
        uses: [
            "Healthcare interoperability between hospital systems",
            "Interface engines that translate HL7 to FHIR",
            "Teaching delimiter-driven parsing and format negotiation",
        ],
        references: [
            "HL7 International, HL7 Version 2.5 Messaging Standard",
            "Benson and Grieve, Principles of Health Interoperability: HL7 and FHIR",
        ],
        workedExample:
            "For 'PID|1||12345^^^MRN' the field separator is | and the component separator is ^, so the parser records PID with fields [PID], [1], [], and [12345, '', '', MRN].",
    },
};

export default module;
