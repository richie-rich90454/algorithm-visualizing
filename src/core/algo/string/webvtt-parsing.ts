/**
 * webvtt-parsing.ts – WebVTT cue parsing.
 *
 * WebVTT is the subtitle format used by HTML video. A file starts with a
 * WEBVTT signature, then blocks separated by blank lines. Each block holds an
 * optional cue identifier, a timing line "start --> end settings", and one or
 * more payload lines. Timestamps are hh:mm:ss.mmm or mm:ss.mmm.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

const DEFAULT_VTT =
    "WEBVTT\n\nintro\n00:00:01.000 --> 00:00:04.000 align:start\nHello world\n\n00:00:05.500 --> 00:00:07.000\nSecond cue";

interface Cue {
    id: string;
    start: number;
    end: number;
    text: string;
    settings: string;
}

function tx(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((c) => {
        const index = Number(c.metadata["index"]);
        return { ...c, state: states.get(index) ?? "idle" };
    });
}

function span(start: number, end: number, state: EntityState): Map<number, EntityState> {
    const states = new Map<number, EntityState>();
    for (let i = start; i < end; i += 1) states.set(i, state);
    return states;
}

function parseTime(value: string): number | null {
    const match = /^(?:(\d+):)?(\d{2}):(\d{2})\.(\d{3})$/.exec(value.trim());
    if (!match) return null;
    const hours = Number(match[1] ?? 0);
    const minutes = Number(match[2]);
    const seconds = Number(match[3]);
    const millis = Number(match[4]);
    if (minutes > 59 || seconds > 59) return null;
    return ((hours * 60 + minutes) * 60 + seconds) * 1000 + millis;
}

const TIMING = /^(\S+)\s*-->\s*(\S+)(.*)$/;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { vtt?: string } | null) ?? {};
    const doc = typeof task.vtt === "string" ? task.vtt : DEFAULT_VTT;
    const lines = doc.split(/\r?\n/);

    let step = 0;
    const cues: Cue[] = [];
    let invalid = 0;
    const frame = (
        display: string,
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: tx(display, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: { cues: cues.map((cue) => ({ id: cue.id, start: cue.start, end: cue.end, text: cue.text })), ...meta },
    });

    let headerSeen = false;
    let pendingId = "";
    let index = 0;
    while (index < lines.length) {
        const line = lines[index] as string;
        const display = line.length > 0 ? line : "(blank)";

        if (!headerSeen) {
            if (/^WEBVTT/.test(line)) {
                headerSeen = true;
                yield frame(display, span(0, Math.min(line.length, 6), "sorted"), "The WEBVTT signature starts the file.", 0);
                step += 1;
                index += 1;
                continue;
            }
            yield frame(display, span(0, line.length, "error"), "Missing WEBVTT signature: no cues can be read.", 0);
            step += 1;
            break;
        }

        if (line.trim() === "") {
            yield frame(display, new Map(), "A blank line separates blocks.", 1);
            step += 1;
            index += 1;
            continue;
        }

        const timing = TIMING.exec(line);
        if (!timing) {
            yield frame(display, span(0, line.length, "highlight"), `Cue identifier "${line}".`, 2, { cueId: line });
            pendingId = line;
            step += 1;
            index += 1;
            continue;
        }

        yield frame(display, span(0, line.length, "comparing"), "Timing line found: start, arrow, end, settings.", 3);
        step += 1;

        const start = parseTime(timing[1] ?? "");
        const end = parseTime(timing[2] ?? "");
        const settings = (timing[3] ?? "").trim();
        const startToken = timing[1] ?? "";
        const endToken = timing[2] ?? "";
        const startAt = line.indexOf(startToken);
        const endAt = line.indexOf(endToken, startAt + startToken.length);
        const timeStates = new Map<number, EntityState>();
        for (let i = startAt; i < startAt + startToken.length; i += 1) timeStates.set(i, "active");
        for (let i = endAt; i < endAt + endToken.length; i += 1) timeStates.set(i, "active");
        yield frame(
            display,
            timeStates,
            `Convert ${startToken} and ${endToken} to milliseconds: ${start ?? "?"} and ${end ?? "?"}.`,
            4,
            { start, end, settings },
        );
        step += 1;

        index += 1;
        const payload: string[] = [];
        while (index < lines.length && (lines[index] as string).trim() !== "") {
            payload.push(lines[index] as string);
            const body = lines[index] as string;
            yield frame(body, new Map(), `Payload line: "${body}".`, 5);
            step += 1;
            index += 1;
        }
        const text = payload.join("\n");

        const ok = start !== null && end !== null && end > start;
        if (!ok) invalid += 1;
        yield frame(
            display,
            ok ? span(0, line.length, "sorted") : span(0, line.length, "error"),
            ok ? `Cue ${start} to ${end} is valid.` : "Cue rejected: the end must come after the start.",
            6,
            { start, end, valid: ok },
        );
        step += 1;

        if (start !== null && end !== null && end > start) {
            cues.push({ id: pendingId, start, end, text, settings });
        }
        pendingId = "";
    }

    const lastCue = cues[cues.length - 1];
    const summary = lastCue ? `first ${cues[0]?.start} ms, last end ${lastCue.end} ms` : "none";
    yield {
        stepNumber: step,
        entities: tx(headerSeen ? `${cues.length} cue(s)` : "invalid file"),
        edges: [],
        description: `Done: ${cues.length} cue(s), ${invalid} rejected; ${summary}.`,
        codeLineNumber: 7,
        layout: "text",
        meta: {
            cues: cues.map((cue) => ({ id: cue.id, start: cue.start, end: cue.end, text: cue.text })),
            count: cues.length,
            invalid,
            headerSeen,
        },
    };
}

const module: AlgorithmModule = {
    id: "webvtt-parsing",
    name: "WebVTT Cue Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { vtt: DEFAULT_VTT },
    visualType: "text",
    run,
    pseudocode: [
        "require the WEBVTT signature on the first line",
        "skip blank lines between blocks",
        "optionally read a cue identifier line",
        "parse the timing line start --> end with optional settings",
        "convert hh:mm:ss.mmm timestamps to milliseconds",
        "collect payload lines until the next blank line",
        "validate that each cue ends after it starts",
        "done: return the ordered list of cues",
    ],
    education: {
        intuition:
            "Subtitles are a list of timed text spans. WebVTT makes that list readable: a signature line, blank-line-separated blocks, a timing arrow, and free text. Parsing is just a state machine over lines, with a tiny timestamp grammar for the one field that needs arithmetic.",
        invariants: [
            "Cues are appended in file order, so their start times are non-decreasing when the file is well formed.",
            "A payload line belongs to the most recent timing line and to no other cue.",
            "Every accepted cue has end greater than start after conversion to milliseconds.",
        ],
        correctness:
            "The loop consumes lines in order: the header branch runs once, blank lines only delimit blocks, a non-timing line is remembered as an identifier, and a timing line opens a cue whose payload is consumed until the next blank line. Converting each timestamp by hours times 3600, minutes times 60, seconds, and milliseconds is exact because the format fixes each field's width. The validity test end > start is precisely the condition for the cue to display for a positive duration, so rejected blocks never enter the cue list.",
        complexityRationale:
            "Every character of the file is visited once while splitting and scanning lines, and each cue stores its own payload, so both time and space are linear in the document size.",
        uses: [
            "Rendering captions for HTML5 video players",
            "Converting subtitle files between SRT, WebVTT, and TTML",
            "Aligning transcripts with media for search and accessibility",
        ],
        references: [
            "World Wide Web Consortium, WebVTT: The Web Video Text Tracks Format, 2019",
            "Web Hypertext Application Technology Working Group, HTML Living Standard, media element text tracks",
        ],
        workedExample:
            'For a file with "00:00:01.000 --> 00:00:04.000" the start converts to 1000 ms and the end to 4000 ms, a 3 second cue. A second block "00:00:05.500 --> 00:00:07.000" gives 5500 ms to 7000 ms, so the final list holds two cues.',
    },
};

export default module;
