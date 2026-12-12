/**
 * mime-multipart-parser.test.ts – Oracle and structural invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mimeParser from "./mime-multipart-parser";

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

/** Independent split-based MIME oracle. */
function oracle(text: string, boundary: string): { bodies: string[]; headerNames: string[] } {
    const chunks = text.split(`--${boundary}`);
    const bodies: string[] = [];
    const headerNames: string[] = [];
    for (let i = 1; i < chunks.length; i += 1) {
        let chunk = String(chunks[i]);
        if (chunk.startsWith("--")) {
            break;
        }
        chunk = chunk.replace(/^\r?\n/, "").replace(/\r?\n$/, "");
        const split = chunk.indexOf("\n\n");
        const headerBlock = split >= 0 ? chunk.slice(0, split) : "";
        const body = split >= 0 ? chunk.slice(split + 2) : chunk;
        const names = headerBlock
            .split(/\r?\n/)
            .filter((line) => line.includes(":"))
            .map((line) => line.slice(0, line.indexOf(":")).trim());
        bodies.push(body);
        headerNames.push(names.join(", "));
    }
    return { bodies, headerNames };
}

describe("MimeMultipartParser", () => {
    it("matches the independent oracle on the default body", () => {
        const frames = collect(mimeParser.run(mimeParser.defaultInput));
        const last = frames[frames.length - 1];
        const expected = oracle(String((mimeParser.defaultInput as { text: string }).text), "frontier");
        expect(last?.meta["bodies"]).toEqual(expected.bodies);
        expect(last?.meta["headerNames"]).toEqual(expected.headerNames);
        expect(last?.meta["parts"]).toBe(2);
    });

    it("counts one part per opening delimiter", () => {
        const boundary = "sep";
        for (const count of [1, 2, 3]) {
            const lines: string[] = [];
            for (let i = 0; i < count; i += 1) {
                lines.push(`--${boundary}`, `X-Index: ${i}`, "", `body ${i}`);
            }
            lines.push(`--${boundary}--`);
            const frames = collect(mimeParser.run({ text: lines.join("\n"), boundary }));
            const last = frames[frames.length - 1];
            expect(last?.meta["parts"]).toBe(count);
            expect(oracle(lines.join("\n"), boundary).bodies).toHaveLength(count);
        }
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(mimeParser.run(mimeParser.defaultInput));
        const lineCount = mimeParser.pseudocode?.length ?? 0;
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
        const first = collect(mimeParser.run(mimeParser.defaultInput));
        const second = collect(mimeParser.run(mimeParser.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
