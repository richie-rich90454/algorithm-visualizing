/**
 * html-entity-encoding.test.ts – Oracle and round-trip invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import htmlEntity from "./html-entity-encoding";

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

const ORACLE_MAP: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
};

/** Independent character-by-character encoder. */
function oracle(text: string): string {
    let output = "";
    for (const char of text) {
        output += ORACLE_MAP[char] ?? char;
    }
    return output;
}

/** Decoder used only to check the round-trip property. */
function decode(escaped: string): string {
    return escaped
        .replace(/&#39;/g, "'")
        .replace(/&quot;/g, '"')
        .replace(/&gt;/g, ">")
        .replace(/&lt;/g, "<")
        .replace(/&amp;/g, "&");
}

describe("HtmlEntityEncoding", () => {
    it("matches the independent oracle and round-trips", () => {
        for (const text of ["", "plain", "a < b & c", `<a href="x">O'Neil</a>`, "&&&"]) {
            const frames = collect(htmlEntity.run({ text }));
            const last = frames[frames.length - 1];
            const output = String(last?.meta["output"]);
            expect(output).toBe(oracle(text));
            expect(decode(output)).toBe(text);
        }
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(htmlEntity.run(htmlEntity.defaultInput));
        const lineCount = htmlEntity.pseudocode?.length ?? 0;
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

    it("marks only the characters appended by the current step", () => {
        const text = "a<";
        const frame = collect(htmlEntity.run({ text })).find((f) =>
            f.description.includes("appended"),
        )!;
        const outputStart = text.length + 4;
        const states = frame.entities
            .filter((e) => Number(e.metadata["index"]) >= outputStart)
            .map((e) => e.state);
        expect(states).toEqual(["sorted", "comparing", "comparing", "comparing", "comparing"]);
    });

    it("is deterministic", () => {
        const first = collect(htmlEntity.run(htmlEntity.defaultInput));
        const second = collect(htmlEntity.run(htmlEntity.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
