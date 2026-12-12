/**
 * srt-subtitle-parsing.ts – SRT Subtitle Parsing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SubRip (SRT) files are a sequence of cues separated by blank lines. Each cue
 * has an index line, a timing line "start --> end" in hours:minutes:seconds,
 * milliseconds, and one or more text lines. The parser walks the blocks, keeps
 * the well-formed cues, and drops the rest instead of failing the whole file.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – every character of the file is scanned once
 *   Space: O(n) for the cue text
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The part of the cue being parsed is YELLOW (comparing).
 *   - A stored cue is GREEN (sorted).
 *   - A malformed block is RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Cues keep the order in which they appear in the file.
 *   - Timestamps are converted to integer milliseconds.
 *   - A bad index or timestamp drops only that block.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/** One parsed subtitle cue. */
interface Cue {
    index: number;
    start: number;
    end: number;
    text: string;
}

/**
 * Build one row of characters with a highlighted range.
 *
 * @param display The text to draw.
 * @param from First highlighted index.
 * @param to One past the last highlighted index.
 * @param state State for the highlighted range.
 * @returns Character entities for the text layout.
 */
function makeView(display: string, from: number, to: number, state: EntityState): VisualEntity[] {
    return makeCharacters(display).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: index >= from && index < to ? state : "idle" };
    });
}

/**
 * Parse an SRT timing line into milliseconds.
 *
 * @param line The timing line.
 * @returns The start and end times, or null when the line is malformed.
 */
function parseTiming(line: string): { start: number; end: number } | null {
    const match = /^(\d{2}):(\d{2}):(\d{2}),(\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2}),(\d{3})/.exec(
        line.trim(),
    );
    if (!match) {
        return null;
    }
    const toMs = (h: string, m: string, s: string, ms: string): number =>
        ((Number(h) * 60 + Number(m)) * 60 + Number(s)) * 1000 + Number(ms);
    return {
        start: toMs(match[1] ?? "0", match[2] ?? "0", match[3] ?? "0", match[4] ?? "0"),
        end: toMs(match[5] ?? "0", match[6] ?? "0", match[7] ?? "0", match[8] ?? "0"),
    };
}

/**
 * The SRT parser generator.
 *
 * @param input `{ text }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const raw =
        typeof task.text === "string"
            ? task.text
            : "1\n00:00:01,000 --> 00:00:04,000\nHello world\nsecond line\n\n2\n00:00:05,500 --> 00:00:07,250\nSecond cue\n\n3\n00:00:09,000 --> bad\nIgnored cue";

    const blocks = raw.replace(/\r\n/g, "\n").split(/\n\s*\n/);
    const cues: Cue[] = [];

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeView(`${blocks.length} blocks`, 0, 0, "idle"),
        edges: [],
        description: `Splitting the file into ${blocks.length} blocks.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { blocks: blocks.length, cues: 0 },
    };
    step += 1;

    for (let b = 0; b < blocks.length; b += 1) {
        const lines = (blocks[b] ?? "").split("\n").filter((line) => line.trim().length > 0);
        if (lines.length < 2) {
            continue;
        }
        const indexLine = lines[0] ?? "";
        const timingLine = lines[1] ?? "";
        const text = lines.slice(2).join("\n");
        const index = Number.parseInt(indexLine.trim(), 10);
        const timing = parseTiming(timingLine);
        const display = `${indexLine} ${timingLine} ${text}`;
        const indexEnd = indexLine.length;
        const timingEnd = indexEnd + 1 + timingLine.length;
        const textStart = timingEnd + 1;

        yield {
            stepNumber: step,
            entities: makeView(display, 0, indexEnd, "comparing"),
            edges: [],
            description: `Block ${b + 1}: reading the index "${indexLine.trim()}".`,
            codeLineNumber: 1,
            layout: "text",
            meta: { block: b + 1, index: Number.isNaN(index) ? -1 : index, cues: cues.length },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeView(display, indexEnd + 1, timingEnd, "comparing"),
            edges: [],
            description: `Block ${b + 1}: reading the timing "${timingLine.trim()}".`,
            codeLineNumber: 2,
            layout: "text",
            meta: {
                block: b + 1,
                start: timing?.start ?? -1,
                end: timing?.end ?? -1,
                cues: cues.length,
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeView(display, textStart, display.length, "comparing"),
            edges: [],
            description: `Block ${b + 1}: cue text is "${text}".`,
            codeLineNumber: 3,
            layout: "text",
            meta: { block: b + 1, text, cues: cues.length },
        };
        step += 1;

        if (Number.isNaN(index) || !timing || timing.end < timing.start) {
            const reason = Number.isNaN(index)
                ? "bad index"
                : !timing
                  ? "bad timing"
                  : "end before start";
            const skipDisplay = `skipped block ${b + 1}: ${reason}`;
            yield {
                stepNumber: step,
                entities: makeView(skipDisplay, 0, skipDisplay.length, "error"),
                edges: [],
                description: `Block ${b + 1} skipped: ${reason}.`,
                codeLineNumber: 4,
                layout: "text",
                meta: { block: b + 1, reason, cues: cues.length },
            };
            step += 1;
            continue;
        }

        cues.push({ index, start: timing.start, end: timing.end, text });
        yield {
            stepNumber: step,
            entities: makeView(display, 0, display.length, "sorted"),
            edges: [],
            description: `Stored cue ${index}: ${timing.start} ms to ${timing.end} ms.`,
            codeLineNumber: 5,
            layout: "text",
            meta: { block: b + 1, index, start: timing.start, end: timing.end, cues: cues.length },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeView(`parsed ${cues.length} cues`, 0, 40, "sorted"),
        edges: [],
        description: `Done: ${cues.length} well-formed cues.`,
        codeLineNumber: 6,
        layout: "text",
        meta: { cues: cues.length, result: cues.map((cue) => ({ ...cue })) },
    };
}

/** The SRT parser module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "An SRT file is a list of records, not a single document. Each record is separated from the next by a blank line, so the parser can treat every block independently: read the index, read the time range, and keep the remaining lines as the caption text.",
        invariants: [
            "Every stored cue came from exactly one input block.",
            "Stored cues appear in file order.",
            "A malformed block never stops later blocks from being parsed.",
        ],
        correctness:
            "Splitting on blank lines recovers the block boundaries, and within a block the first two lines are fixed by the format while the rest is free text. The index is accepted only when it parses as an integer, and the timing line only when it matches the full timestamp pattern and ends after it starts. Those are exactly the conditions for a usable cue, so the kept set is sound; every well-formed block satisfies them, so it is also complete.",
        complexityRationale:
            "The file is split and each character is inspected a constant number of times, so the work is linear in the input size. The cues together hold at most the input text, giving linear space.",
        uses: [
            "Loading subtitles for video players",
            "Converting SRT to other caption formats",
            "Cleaning caption files before indexing",
        ],
        references: [
            "SubRip subtitle format specification (widely mirrored, informal)",
            "W3C WebVTT specification, for a related timed-text format",
        ],
        workedExample:
            'The block "2\\n00:00:05,500 --> 00:00:07,250\\nSecond cue" has index 2, start 5500 ms, end 7250 ms, and text "Second cue". A block whose timing line does not match the timestamp pattern is dropped with a reason.',
    },
    id: "srt-subtitle-parsing",
    name: "SRT Subtitle Parsing",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    // Two good blocks plus one with a malformed timing line.
    defaultInput: {
        text: "1\n00:00:01,000 --> 00:00:04,000\nHello world\nsecond line\n\n2\n00:00:05,500 --> 00:00:07,250\nSecond cue\n\n3\n00:00:09,000 --> bad\nIgnored cue",
    },
    visualType: "text",
    run,
    pseudocode: [
        "split the input into blocks separated by blank lines",
        "read the cue index from the first line",
        "read the start and end times from the arrow line",
        "collect the remaining lines as the cue text",
        "skip the block if the index or the times are malformed",
        "store the cue",
        "done: return the cues",
    ],
};

export default module;
