/** Known homoglyph pairs, idempotence, NFD and ignorable properties, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./unicode-confusable-skeleton";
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
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (requireCoverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function skeletonOf(text: string): string {
    const frames = [...mod.run({ text })];
    checkFrames(frames, false);
    return String(frames[frames.length - 1]?.meta["result"] ?? "");
}

describe("Unicode Confusable Skeleton", () => {
    it("gives lookalikes the same skeleton", () => {
        expect(skeletonOf("paypal")).toBe("paypal");
        expect(skeletonOf("p\u0430yp\u0430l")).toBe("paypal");
        expect(skeletonOf("scope")).toBe("scope");
        expect(skeletonOf("\u0455\u0441\u043E\u0440\u0435")).toBe("scope");
        expect(skeletonOf("h\u0435ll\u043E")).toBe(skeletonOf("hello"));
        expect(skeletonOf("\u0430dmin")).toBe("admin");
    });

    it("is idempotent and stays in NFD", () => {
        for (const text of ["p\u0430yp\u0430l\u200B", "A\u030A", "\u201Cquoted\u201D", "caf\u00E9", "x0y1z5"]) {
            const once = skeletonOf(text);
            expect(skeletonOf(once)).toBe(once);
            expect(once).toBe(once.normalize("NFD"));
        }
    });

    it("removes default-ignorable code points", () => {
        expect(skeletonOf("a\u200Bb")).toBe("ab");
        expect(skeletonOf("a\u00ADb")).toBe("ab");
        expect(skeletonOf("a\uFE0Fb")).toBe("ab");
    });

    it("unifies punctuation variants", () => {
        expect(skeletonOf("\u201Cx\u201D")).toBe(skeletonOf("\"x\""));
        expect(skeletonOf("a\u2014b")).toBe("a-b");
        expect(skeletonOf("a\u2013b")).toBe("a-b");
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        checkFrames(first, true);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
