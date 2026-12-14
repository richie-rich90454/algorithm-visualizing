import { describe, expect, it } from "vitest";
import mod from "./webvtt-parsing";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function last(input: unknown = mod.defaultInput): VisualFrame {
    const list = frames(input);
    return list[list.length - 1] as VisualFrame;
}

function oracleTime(value: string): number {
    const [clock, millis] = value.split(".");
    const parts = (clock ?? "").split(":").map(Number);
    const seconds = parts.reduce((total, part) => total * 60 + part, 0);
    return seconds * 1000 + Number(millis ?? 0);
}

interface OracleCue {
    id: string;
    start: number;
    end: number;
    text: string;
}

/** Independent line scanner: timing regex, following payload, positive duration. */
function oracleCues(doc: string): OracleCue[] {
    const lines = doc.split(/\r?\n/);
    const cues: OracleCue[] = [];
    for (let i = 0; i < lines.length; i += 1) {
        const match = /^(\S+)\s*-->\s*(\S+)/.exec(lines[i] as string);
        if (!match) continue;
        const start = oracleTime(match[1] as string);
        const end = oracleTime(match[2] as string);
        const previous = lines[i - 1] ?? "";
        const id = previous.trim() !== "" && !/-->/.test(previous) ? previous : "";
        const payload: string[] = [];
        let j = i + 1;
        while (j < lines.length && (lines[j] as string).trim() !== "") {
            payload.push(lines[j] as string);
            j += 1;
        }
        if (end > start) cues.push({ id, start, end, text: payload.join("\n") });
        i = j - 1;
    }
    return cues;
}

describe("WebVTT Cue Parsing", () => {
    it("extracts the same cues as an independent scanner", () => {
        const final = last();
        const doc = (mod.defaultInput as { vtt: string }).vtt;
        const expected = oracleCues(doc);
        expect(final.meta["count"]).toBe(expected.length);
        const cues = final.meta["cues"] as Array<Record<string, unknown>>;
        expect(cues.map((cue) => cue["start"])).toEqual(expected.map((cue) => cue.start));
        expect(cues.map((cue) => cue["end"])).toEqual(expected.map((cue) => cue.end));
        expect(cues.map((cue) => cue["text"])).toEqual(expected.map((cue) => cue.text));
        expect(cues.map((cue) => cue["id"])).toEqual(expected.map((cue) => cue.id));
    });

    it("rejects a cue whose end precedes its start", () => {
        const final = last({ vtt: "WEBVTT\n\n00:00:05.000 --> 00:00:02.000\nBackwards" });
        expect(final.meta["count"]).toBe(0);
        expect(final.meta["invalid"]).toBe(1);
    });

    it("reports a missing signature instead of throwing", () => {
        const final = last({ vtt: "00:00:01.000 --> 00:00:02.000\nNo header" });
        expect(final.meta["headerSeen"]).toBe(false);
        expect(final.meta["count"]).toBe(0);
    });

    it("has well-shaped frames covering every pseudocode line", () => {
        const list = frames();
        const used = new Set<number>();
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) expect(used.has(line)).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
