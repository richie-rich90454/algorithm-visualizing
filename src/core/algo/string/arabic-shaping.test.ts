/** Hand-derived joining forms as an independent oracle, plus frame and termination checks. */
import { describe, expect, it } from "vitest";
import mod from "./arabic-shaping";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function forms(input: { text: string }): string[] {
    const final = frames(input).at(-1) as VisualFrame;
    return final.entities.map((entity) => entity.metadata["form"] as string);
}

describe("Arabic Joining Forms", () => {
    it("produces well-formed frames", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(used.has(index)).toBe(true));
    });

    it("matches hand-derived forms", () => {
        expect(forms({ text: "\u0633\u0644\u0627\u0645" })).toEqual(["initial", "medial", "final", "isolated"]);
        expect(forms({ text: "\u0645\u0631\u062D\u0628\u0627" })).toEqual(["initial", "final", "initial", "medial", "final"]);
        expect(forms({ text: "\u0643\u062A\u0627\u0628" })).toEqual(["initial", "medial", "final", "isolated"]);
        expect(forms({ text: "\u0648" })).toEqual(["isolated"]);
        expect(forms({ text: "\u0628\u0628" })).toEqual(["initial", "final"]);
        expect(forms({ text: "\u0627\u0644\u0644\u0647" })).toEqual(["isolated", "initial", "medial", "final"]);
    });

    it("uses the expected presentation forms and preserves length", () => {
        const final = frames({ text: "\u0633\u0644\u0627\u0645" }).at(-1) as VisualFrame;
        expect(final.meta["shaped"]).toBe("\uFEB3\uFEE0\uFE8E\uFEE1");
        for (const text of ["\u0633\u0644\u0627\u0645", "\u0643\u062A\u0627\u0628", "\u0627\u0644\u0644\u0647"]) {
            const shaped = (frames({ text }).at(-1) as VisualFrame).meta["shaped"] as string;
            expect([...shaped].length).toBe([...text].length);
        }
    });

    it("treats a combining mark as transparent", () => {
        const withMark = forms({ text: "\u0633\u064E\u0644\u0627\u0645" });
        const withoutMark = forms({ text: "\u0633\u0644\u0627\u0645" });
        expect(withMark.filter((form) => form !== "transparent")).toEqual(withoutMark);
        expect(withMark).toContain("transparent");
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
