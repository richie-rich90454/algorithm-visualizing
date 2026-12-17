/** Independent break oracle, frame shape, determinism, and termination for line breaking. */
import { describe, expect, it } from "vitest";
import mod from "./unicode-line-breaking";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage)
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

/** Plain ASCII rule of thumb: break after spaces, newlines, hyphens, and slashes. */
function referenceBreaks(text: string): number[] {
    const out: number[] = [];
    for (let i = 1; i < text.length; i += 1) {
        const prev = text[i - 1] ?? "";
        const cur = text[i] ?? "";
        if ((prev === " " || prev === "\t") && cur !== " " && cur !== "\t") out.push(i);
        else if (prev === "\n" || prev === "\r") out.push(i);
        else if ((prev === "-" || prev === "/") && /[A-Za-z0-9]/.test(cur)) out.push(i);
    }
    return out;
}

describe("Unicode Line Breaking", () => {
    const texts = [
        "Hi, world-wide web.",
        "hello world",
        "a-b-c",
        "path/to/file",
        "abc",
        "a  b",
        "line\nbreak",
        "one\ntwo\nthree",
        "a\n\nb",
    ];

    for (const text of texts) {
        it(`matches the reference for ${JSON.stringify(text)}`, () => {
            const frames = [...mod.run({ text })];
            checkFrames(frames, text === "Hi, world-wide web.");
            const positions = String(frames[frames.length - 1]?.meta["positions"] ?? "");
            const actual = positions.length > 0 ? positions.split(",").map(Number) : [];
            expect(actual).toEqual(referenceBreaks(text));
        });
    }

    it("keeps positions sorted and unique", () => {
        const frames = [...mod.run({ text: "a  b--c  d" })];
        const positions = String(frames[frames.length - 1]?.meta["positions"] ?? "");
        const actual = positions.length > 0 ? positions.split(",").map(Number) : [];
        expect(actual).toEqual([...new Set(actual)].sort((a, b) => a - b));
    });

    it("never breaks inside a word", () => {
        const frames = [...mod.run({ text: "supercalifragilistic" })];
        expect(frames[frames.length - 1]?.meta["count"]).toBe(0);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((frame) => frame.description)).toEqual(
            first.map((frame) => frame.description),
        );
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
