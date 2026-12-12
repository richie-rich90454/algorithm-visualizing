/**
 * bcp47-language-tag-parsing.test.ts – Expected role tables and invariants.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import bcp47 from "./bcp47-language-tag-parsing";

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

/** Hand-written expected roles, independent of the parser implementation. */
const CASES: Array<[string, string[]]> = [
    ["en", ["language"]],
    ["en-US", ["language", "region"]],
    ["zh-Hant", ["language", "script"]],
    ["de-CH-1901", ["language", "region", "variant"]],
    ["sr-Latn-RS", ["language", "script", "region"]],
    [
        "zh-yue-Hant-TW-1901-a-bbb-x-priv",
        [
            "language",
            "extlang",
            "script",
            "region",
            "variant",
            "extension",
            "extension",
            "private-use",
            "private-use",
        ],
    ],
    ["x-private", ["private-use", "private-use"]],
    [
        "en-a-bbb-x-a-ccc",
        ["language", "extension", "extension", "private-use", "private-use", "private-use"],
    ],
];

describe("Bcp47LanguageTagParsing", () => {
    it("assigns the expected role to every subtag", () => {
        for (const [tag, expected] of CASES) {
            const frames = collect(bcp47.run({ tag }));
            const last = frames[frames.length - 1];
            expect(last?.meta["roles"]).toEqual(expected);
        }
    });

    it("classifies exactly one subtag per hyphen-separated piece", () => {
        for (const [tag] of CASES) {
            const frames = collect(bcp47.run({ tag }));
            const last = frames[frames.length - 1];
            const roles = last?.meta["roles"] as string[];
            expect(roles.length).toBe(tag.split("-").length);
        }
    });

    it("produces well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(bcp47.run(bcp47.defaultInput));
        const lineCount = bcp47.pseudocode?.length ?? 0;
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
        const first = collect(bcp47.run(bcp47.defaultInput));
        const second = collect(bcp47.run(bcp47.defaultInput));
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
