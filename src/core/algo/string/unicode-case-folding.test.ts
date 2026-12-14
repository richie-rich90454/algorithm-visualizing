/** Independent folding oracle, idempotence, frame shape, coverage, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./unicode-case-folding";
import type { VisualFrame } from "@/types";

const SPECIAL: Record<string, string> = {
    "ß": "ss",
    "ẞ": "ss",
    "İ": "i\u0307",
    "ſ": "s",
    "ς": "σ",
    "Σ": "σ",
    "ﬀ": "ff",
    "ﬁ": "fi",
    "ﬂ": "fl",
    "ﬃ": "ffi",
    "ﬄ": "ffl",
    "ﬅ": "st",
    "ﬆ": "st",
    "ŉ": "\u02BCn",
    "ǰ": "j\u030C",
    "և": "եւ",
};

function oracle(text: string): string {
    return Array.from(text)
        .map((char) => SPECIAL[char] ?? char.toLowerCase())
        .join("");
}

function finalMeta(text: string): VisualFrame {
    const frames = [...mod.run({ text })];
    return frames[frames.length - 1] as VisualFrame;
}

function checkFrames(frames: VisualFrame[], coverage = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

describe("Unicode Case Folding", () => {
    const cases = ["Straße İΣς", "Straße", "İ", "ΣΣ", "ς", "ﬁ", "ABC", "ẞ", "ǰ", "", "MiXeD 123"];

    for (const text of cases) {
        it(`folds "${text}"`, () => {
            const frames = [...mod.run({ text })];
            checkFrames(frames);
            const final = frames[frames.length - 1] as VisualFrame;
            expect(final.meta["folded"]).toBe(oracle(text));
        });
    }

    it("references every pseudocode line on the default input", () => {
        checkFrames([...mod.run(mod.defaultInput)], true);
    });

    it("is idempotent", () => {
        for (const text of cases) {
            const once = finalMeta(text).meta["folded"] as string;
            const twice = finalMeta(once).meta["folded"] as string;
            expect(twice).toBe(once);
        }
    });

    it("expands the sharp s and the ligature", () => {
        expect(finalMeta("ß").meta["folded"]).toBe("ss");
        expect(finalMeta("ﬁ").meta["folded"]).toBe("fi");
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
