/**
 * yaml-subset-parser.test.ts – Oracle and structural invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import yamlParser from "./yaml-subset-parser";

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

/** Final parsed value reported by the last frame. */
function parsed(generator: Generator<VisualFrame, void, unknown>): unknown {
    const frames = collect(generator);
    const last = frames[frames.length - 1];
    return JSON.parse(String(last?.meta["parsed"]));
}

describe("YamlSubsetParser", () => {
    it("parses a mixed mapping, sequence, and nested block", () => {
        const text =
            "name: algorithm\ndepth: 2\ntags:\n  - sorting\n  - search\nconfig:\n  enabled: true";
        expect(parsed(yamlParser.run({ text }))).toEqual({
            name: "algorithm",
            depth: 2,
            tags: ["sorting", "search"],
            config: { enabled: true },
        });
    });

    it("agrees with a line-splitting oracle on flat mappings", () => {
        const lines = Array.from(
            { length: 8 },
            (_, i) => `key${i}: ${i % 2 === 0 ? i : `value${i}`}`,
        );
        const text = lines.join("\n");
        const expected: Record<string, string | number> = {};
        for (const line of lines) {
            const [key, value] = line.split(":").map((part) => part.trim());
            expected[String(key)] = /^\d+$/.test(String(value)) ? Number(value) : String(value);
        }
        expect(parsed(yamlParser.run({ text }))).toEqual(expected);
    });

    it("handles a top-level sequence and skips comments", () => {
        const text = "# a comment\n- alpha\n- beta\n- 3";
        expect(parsed(yamlParser.run({ text }))).toEqual(["alpha", "beta", 3]);
    });

    it("does not swallow a sibling line as the value of an empty key", () => {
        expect(parsed(yamlParser.run({ text: "a:\nb: 1" }))).toEqual({ a: null, b: 1 });
        expect(parsed(yamlParser.run({ text: "a:\n- x\n- y" }))).toEqual({ a: ["x", "y"] });
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(yamlParser.run(yamlParser.defaultInput));
        const lineCount = yamlParser.pseudocode?.length ?? 0;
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
        const first = collect(yamlParser.run(yamlParser.defaultInput));
        const second = collect(yamlParser.run(yamlParser.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
