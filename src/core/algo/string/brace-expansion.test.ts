/**
 * brace-expansion.test.ts – Regex oracle and invariants for brace expansion.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import braceExpansion from "./brace-expansion";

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

/** Independent innermost-first expansion, valid for non-nested patterns. */
function oracle(pattern: string): string[] {
    const group = /\{([^{}]*)\}/;
    let results = [pattern];
    while (results.some((item) => group.test(item))) {
        results = results.flatMap((item) => {
            const match = group.exec(item);
            if (!match) {
                return [item];
            }
            const body = match[1] ?? "";
            return body
                .split(",")
                .map(
                    (alt) =>
                        item.slice(0, match.index) +
                        alt +
                        item.slice(match.index + match[0].length),
                );
        });
    }
    return results;
}

describe("BraceExpansion", () => {
    it("matches the regex oracle on non-nested patterns", () => {
        for (const pattern of [
            "plain",
            "a{b,c}",
            "{x,y}{1,2}",
            "pre{a,b,c}post",
            "a{}b",
            "a{b,}c",
        ]) {
            const frames = collect(braceExpansion.run({ pattern }));
            const last = frames[frames.length - 1];
            expect(last?.meta["expanded"]).toEqual(oracle(pattern));
        }
    });

    it("handles nested groups without duplicating results", () => {
        const frames = collect(braceExpansion.run({ pattern: "{a,{b,c}}" }));
        const last = frames[frames.length - 1];
        expect(last?.meta["expanded"]).toEqual(["a", "b", "c"]);
    });

    it("keeps an unmatched brace as a literal", () => {
        const frames = collect(braceExpansion.run({ pattern: "a{b" }));
        expect(frames[frames.length - 1]?.meta["expanded"]).toEqual(["a{b"]);
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(braceExpansion.run(braceExpansion.defaultInput));
        const lineCount = braceExpansion.pseudocode?.length ?? 0;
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
        const first = collect(braceExpansion.run(braceExpansion.defaultInput));
        const second = collect(braceExpansion.run(braceExpansion.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
