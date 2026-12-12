/**
 * srt-subtitle-parsing.test.ts – Independent cue extraction and invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import srt from "./srt-subtitle-parsing";

/** Drain a generator with a hard cap so a bug cannot hang the suite. */
function collect(generator: Generator<VisualFrame, void, unknown>): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of generator) {
        frames.push(frame);
        if (frames.length > 20000) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

/** Independent block-by-block extraction of the well-formed cues. */
function oracle(raw: string): Array<{ index: number; start: number; end: number; text: string }> {
    const cues: Array<{ index: number; start: number; end: number; text: string }> = [];
    for (const block of raw.replace(/\r\n/g, "\n").split(/\n{2,}/)) {
        const lines = block.split("\n");
        const index = Number.parseInt((lines[0] ?? "").trim(), 10);
        const match = /(\d{2}):(\d{2}):(\d{2}),(\d{3}) --> (\d{2}):(\d{2}):(\d{2}),(\d{3})/.exec(
            lines[1] ?? "",
        );
        if (Number.isNaN(index) || !match) {
            continue;
        }
        const toMs = (offset: number): number =>
            ((Number(match[offset]) * 60 + Number(match[offset + 1])) * 60 +
                Number(match[offset + 2])) *
                1000 +
            Number(match[offset + 3]);
        const start = toMs(1);
        const end = toMs(5);
        if (end < start) {
            continue;
        }
        cues.push({ index, start, end, text: lines.slice(2).join("\n") });
    }
    return cues;
}

const SAMPLE =
    "1\n00:00:01,000 --> 00:00:04,000\nHello world\nsecond line\n\n2\n00:00:05,500 --> 00:00:07,250\nSecond cue\n\n3\n00:00:09,000 --> bad\nIgnored cue";

describe("SrtSubtitleParsing", () => {
    it("matches the independent oracle on several files", () => {
        for (const text of [
            SAMPLE,
            "",
            "1\n00:00:00,000 --> 00:00:01,000\nOnly cue",
            "x\n00:00:00,000 --> 00:00:01,000\ntext",
        ]) {
            const frames = collect(srt.run({ text }));
            const last = frames[frames.length - 1];
            expect(last?.meta["result"]).toEqual(oracle(text));
        }
    });

    it("drops only the malformed block", () => {
        const frames = collect(srt.run({ text: SAMPLE }));
        const result = frames[frames.length - 1]?.meta["result"] as Array<{ index: number }>;
        expect(result.map((cue) => cue.index)).toEqual([1, 2]);
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(srt.run(srt.defaultInput));
        const lineCount = srt.pseudocode?.length ?? 0;
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("text");
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(srt.run(srt.defaultInput));
        const second = collect(srt.run(srt.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
