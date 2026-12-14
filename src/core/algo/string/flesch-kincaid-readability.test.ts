/** Flesch-Kincaid: independent counts and formulas, frame shape, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./flesch-kincaid-readability";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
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

function refSyllables(word: string): number {
    const w = word.toLowerCase().replace(/[^a-z]/g, "");
    if (!w) return 0;
    const groups = w.match(/[aeiouy]+/g)?.length ?? 0;
    let count = w.length <= 3 ? 1 : groups;
    if (w.length > 3 && w.endsWith("e")) count -= 1;
    if (w.length > 3 && w.endsWith("le") && !/[aeiouy]le$/.test(w)) count += 1;
    return Math.max(1, count);
}

function reference(text: string): { words: number; sentences: number; syllables: number; ease: number; grade: number } {
    const words = text.split(/\s+/).map((t) => t.replace(/[^A-Za-z]/g, "")).filter(Boolean);
    const marks = text.match(/[.!?]+(?=\s|$)/g)?.length ?? 0;
    const sentences = words.length === 0 ? 0 : Math.max(1, marks);
    const syllables = words.reduce((sum, w) => sum + refSyllables(w), 0);
    const ease = words.length === 0 ? 0 : 206.835 - 1.015 * (words.length / sentences) - 84.6 * (syllables / words.length);
    const grade = words.length === 0 ? 0 : 0.39 * (words.length / sentences) + 11.8 * (syllables / words.length) - 15.59;
    return { words: words.length, sentences, syllables, ease, grade };
}

function finalMeta(frames: VisualFrame[]): Record<string, unknown> {
    return (frames[frames.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

describe("Flesch-Kincaid Readability", () => {
    it("counts syllables on unambiguous words", () => {
        const cases: Array<[string, number]> = [
            ["cat", 1],
            ["table", 2],
            ["people", 2],
            ["make", 1],
            ["readability", 5],
            ["rhythm", 1],
            ["queue", 1],
        ];
        for (const [word, count] of cases) {
            const frames = [...mod.run({ text: word })];
            expect(finalMeta(frames)["totalSyllables"]).toBe(count);
        }
    });

    it("computes both scores for a hand-checked sentence", () => {
        const meta = finalMeta([...mod.run({ text: "The cat sat on the mat." })]);
        expect(meta["words"]).toBe(6);
        expect(meta["sentences"]).toBe(1);
        expect(meta["totalSyllables"]).toBe(6);
        expect(Number(meta["ease"])).toBeCloseTo(116.145, 6);
        expect(Number(meta["grade"])).toBeCloseTo(-1.45, 6);
    });

    it("agrees with an independent counter on several texts", () => {
        const texts = [
            mod.defaultInput as { text: string },
            { text: "Pack my box with five dozen liquor jugs." },
            { text: "Readability matters! Does it? Yes." },
            { text: "" },
        ];
        for (const input of texts) {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            const meta = finalMeta(frames);
            const referenceCounts = reference(input.text);
            expect(meta["words"]).toBe(referenceCounts.words);
            expect(meta["sentences"]).toBe(referenceCounts.sentences);
            expect(meta["totalSyllables"]).toBe(referenceCounts.syllables);
            expect(Number(meta["ease"])).toBeCloseTo(referenceCounts.ease, 9);
            expect(Number(meta["grade"])).toBeCloseTo(referenceCounts.grade, 9);
        }
    });

    it("is deterministic and covers the pseudocode", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first, true);
        expect(second.map((frame) => frame.meta)).toEqual(first.map((frame) => frame.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
