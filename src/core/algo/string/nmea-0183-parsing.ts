/**
 * nmea-0183-parsing.ts – NMEA 0183 sentence parsing.
 *
 * NMEA 0183 is the line protocol spoken by GPS receivers and many marine
 * instruments. One sentence is a printable string framed by '$' and '*',
 * with comma-separated fields and a two-digit hexadecimal checksum equal to
 * the XOR of every character between the frame delimiters.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

const DEFAULT_SENTENCE =
    "$GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47";

interface FieldSpan {
    value: string;
    start: number;
    end: number;
}

function tx(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((c) => {
        const index = Number(c.metadata["index"]);
        return { ...c, state: states.get(index) ?? "idle" };
    });
}

function range(start: number, end: number, state: EntityState): Map<number, EntityState> {
    const states = new Map<number, EntityState>();
    for (let i = Math.max(0, start); i < end; i += 1) states.set(i, state);
    return states;
}

/** Split the payload into fields while remembering each field's character span. */
function fieldSpans(sentence: string): FieldSpan[] {
    const star = sentence.indexOf("*");
    const stop = star >= 0 ? star : sentence.length;
    const fields: FieldSpan[] = [];
    let start = sentence.startsWith("$") ? 1 : 0;
    for (let i = start; i <= stop; i += 1) {
        if (i === stop || sentence[i] === ",") {
            fields.push({ value: sentence.slice(start, i), start, end: i });
            start = i + 1;
        }
    }
    return fields;
}

/** XOR of every character between '$' and '*'. */
function xorChecksum(sentence: string): number {
    const star = sentence.indexOf("*");
    const start = sentence.startsWith("$") ? 1 : 0;
    const stop = star >= 0 ? star : sentence.length;
    let sum = 0;
    for (let i = start; i < stop; i += 1) sum ^= sentence.charCodeAt(i);
    return sum;
}

function hex(value: number): string {
    return value.toString(16).toUpperCase().padStart(2, "0");
}

/** Convert NMEA degrees-and-minutes (ddmm.mmmm) plus hemisphere to decimal degrees. */
function coordinate(dm: string, hemisphere: string): number | null {
    const raw = Number(dm);
    if (!Number.isFinite(raw)) return null;
    const degrees = Math.trunc(raw / 100);
    const minutes = raw - degrees * 100;
    const decimal = degrees + minutes / 60;
    return hemisphere === "S" || hemisphere === "W" ? -decimal : decimal;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sentence?: string } | null) ?? {};
    const sentence = typeof task.sentence === "string" ? task.sentence : DEFAULT_SENTENCE;
    const text = sentence.trim();

    let step = 0;
    const frame = (
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: tx(text, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { sentence: text, ...meta },
    });

    yield frame(new Map(), `Read the NMEA sentence "${text}".`, 0);
    step += 1;

    const star = text.indexOf("*");
    const stop = star >= 0 ? star : text.length;
    const computed = xorChecksum(text);
    const given = star >= 0 ? text.slice(star + 1, star + 3).toUpperCase() : "";

    yield frame(
        range(1, stop, "comparing"),
        `XOR every character between $ and *: the checksum is ${hex(computed)}.`,
        1,
        { computed: hex(computed) },
    );
    step += 1;

    const valid = given === hex(computed);
    yield frame(
        star >= 0 ? range(star + 1, Math.min(text.length, star + 3), valid ? "sorted" : "error") : new Map(),
        valid
            ? `The transmitted checksum ${given} matches.`
            : `The transmitted checksum ${given || "(missing)"} does not match ${hex(computed)}.`,
        2,
        { given, valid },
    );
    step += 1;

    const fields = fieldSpans(text);
    const commaStates = new Map<number, EntityState>();
    for (const field of fields) if (text[field.end] === ",") commaStates.set(field.end, "highlight");
    yield frame(commaStates, `Split the payload into ${fields.length} comma-separated fields.`, 3, {
        fields: fields.map((field) => field.value),
    });
    step += 1;

    const head = fields[0]?.value ?? "";
    const talker = head.slice(0, 2);
    const type = head.slice(2);
    yield frame(range(fields[0]?.start ?? 0, fields[0]?.end ?? 0, "highlight"), `Talker ${talker || "?"}, sentence type ${type || "?"}.`, 4, {
        talker,
        type,
    });
    step += 1;

    const decoded: Record<string, string> = {};
    const labels: Array<[number, string]> = [
        [1, "UTC time"],
        [2, "latitude"],
        [4, "longitude"],
        [7, "satellites"],
        [9, "altitude"],
    ];
    for (const [index, label] of labels) {
        const field = fields[index];
        if (!field || field.value === "") continue;
        decoded[label] = field.value;
        yield frame(range(field.start, field.end, "active"), `${label}: ${field.value}.`, 5, {
            field: label,
            value: field.value,
        });
        step += 1;
    }

    const latitude = coordinate(fields[2]?.value ?? "", fields[3]?.value ?? "");
    const longitude = coordinate(fields[4]?.value ?? "", fields[5]?.value ?? "");
    const coordinateStates = new Map<number, EntityState>();
    for (const field of [fields[2], fields[3], fields[4], fields[5]]) {
        if (!field) continue;
        for (let i = field.start; i < field.end; i += 1) coordinateStates.set(i, "sorted");
    }
    yield frame(
        coordinateStates,
        `Convert degrees and minutes: latitude ${latitude === null ? "n/a" : latitude.toFixed(5)}, longitude ${longitude === null ? "n/a" : longitude.toFixed(5)}.`,
        6,
        { latitude, longitude },
    );
    step += 1;

    yield frame(
        star >= 0 ? range(star + 1, Math.min(text.length, star + 3), valid ? "sorted" : "error") : new Map(),
        `Done: checksum ${valid ? "valid" : "invalid"}, position ${latitude === null ? "unknown" : latitude.toFixed(5)}, ${longitude === null ? "unknown" : longitude.toFixed(5)}.`,
        7,
        {
            valid,
            latitude,
            longitude,
            decoded,
        },
    );
}

const module: AlgorithmModule = {
    id: "nmea-0183-parsing",
    name: "NMEA 0183 Sentence Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { sentence: DEFAULT_SENTENCE },
    visualType: "text",
    run,
    pseudocode: [
        "read the sentence framed by $ and *",
        "XOR every character between the delimiters to get the checksum",
        "compare the computed checksum with the two transmitted hex digits",
        "split the payload on commas into fields",
        "read the talker id and sentence type from the first field",
        "decode the fields: time, latitude, hemisphere, longitude, fix, satellites, altitude",
        "convert degrees and minutes to decimal degrees, negating for S and W",
        "done: report the checksum verdict and the decoded position",
    ],
    education: {
        intuition:
            "A GPS receiver keeps its output human-readable by sending short ASCII sentences. Each sentence starts with '$', names a talker and a sentence type, carries comma-separated values, and ends with '*' plus a checksum. Because the checksum is a simple XOR over the payload, a receiver or a downstream program can reject a line corrupted in transit before trusting the coordinates inside it.",
        invariants: [
            "The checksum equals the XOR of every character strictly between '$' and '*'.",
            "Splitting on commas preserves the field order defined by the sentence type, so field k always means the same thing for a given type.",
            "A coordinate in degrees and minutes ddmm.mmmm converts to dd + mm.mmmm / 60, with the sign taken from the hemisphere.",
        ],
        correctness:
            "The XOR accumulator visits exactly the bytes the sender covered, and XOR is associative and self-inverse, so the computed value equals the transmitted one exactly when no character changed. Field splitting is a left-to-right scan that emits one span per comma, which reproduces the sender's ordering. The coordinate conversion separates the integer degrees from the remaining minutes and divides by sixty because one degree is sixty minutes; the hemisphere only flips the sign.",
        complexityRationale:
            "Every phase makes a single left-to-right pass over the sentence, and a sentence has a bounded length, so time is linear in the number of characters. The field spans and the rendered character entities each use linear space.",
        uses: [
            "Reading position and time from consumer and marine GPS receivers",
            "Synchronizing clocks and logging tracks from NMEA data streams",
            "Validating sensor lines before they enter a navigation filter",
        ],
        references: [
            "National Marine Electronics Association, NMEA 0183 Standard, 2002",
            "Langley, NMEA 0183: A GPS Receiver Interface Standard, GPS World, 1995",
        ],
        workedExample:
            "For $GPGGA,123519,4807.038,N,01131.000,E,1,08,0.9,545.4,M,46.9,M,,*47 the XOR of the payload is 0x47, so the checksum matches. The latitude 4807.038 N becomes 48 + 7.038/60 = 48.1173 degrees, and the longitude 01131.000 E becomes 11 + 31/60 = 11.5167 degrees.",
    },
};

export default module;
