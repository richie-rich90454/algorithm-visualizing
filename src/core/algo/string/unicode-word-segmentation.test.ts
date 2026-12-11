/** Intl.Segmenter cross-check, known cases, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./unicode-word-segmentation";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], requireCoverage: boolean): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
    });
    if (requireCoverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

function segmentsOf(text: string): string[] {
    const frames = [...mod.run({ text })];
    checkFrames(frames, false);
    return (frames[frames.length - 1]?.meta["segments"] ?? []) as string[];
}

function intlSegments(text: string): string[] {
    const segmenter = new Intl.Segmenter("en", { granularity: "word" });
    return [...segmenter.segment(text)].map((part) => part.segment);
}

describe("Unicode Word Segmentation", () => {
    it("matches known segmentations", () => {
        expect(segmentsOf("hello")).toEqual(["hello"]);
        expect(segmentsOf("hello world")).toEqual(["hello", " ", "world"]);
        expect(segmentsOf("3.14")).toEqual(["3.14"]);
        expect(segmentsOf("can't")).toEqual(["can't"]);
        expect(segmentsOf("a,b")).toEqual(["a", ",", "b"]);
        expect(segmentsOf("e\u0301")).toEqual(["e\u0301"]);
        expect(segmentsOf("snake_case")).toEqual(["snake_case"]);
        expect(segmentsOf("🇺🇸")).toEqual(["🇺🇸"]);
        expect(segmentsOf("")).toEqual([]);
    });

    it("agrees with Intl.Segmenter on plain text", () => {
        for (const text of ["Hello, world!", "3.14 is pi", "can't stop", "foo_bar baz", "a,b;c", "  "]) {
            expect(segmentsOf(text)).toEqual(intlSegments(text));
        }
    });

    it("always partitions the input", () => {
        for (const text of ["Hello, world!\nCan't stop e\u0301 3.14 snake_case 🇺🇸  end", "a b", ""]) {
            const segments = segmentsOf(text);
            expect(segments.join("")).toBe(text);
        }
        checkFrames([...mod.run(mod.defaultInput)], true);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
