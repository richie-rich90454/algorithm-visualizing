/**
 * sentence-segmentation.test.ts – Expected spans, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./sentence-segmentation";

function frames(input: unknown = mod.defaultInput) {
    return [...mod.run(input)];
}

function sentences(text: string): string[] {
    const list = frames({ text });
    return (list[list.length - 1]?.meta.sentences as string[]) ?? [];
}

describe("Sentence Segmentation", () => {
    it("produces well-formed frames in range", () => {
        const list = frames();
        expect(list.length).toBeGreaterThan(0);
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames().map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(used.has(index)).toBe(true));
    });

    it("terminates", () => {
        let count = 0;
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame).toBeDefined();
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });

    it("splits hand-checked examples", () => {
        expect(sentences("Dr. Smith paid 3.14 dollars, e.g. in coins. Was she late? No!")).toEqual([
            "Dr. Smith paid 3.14 dollars, e.g. in coins.",
            "Was she late?",
            "No!",
        ]);
        expect(sentences("Hello world. This is fine!")).toEqual(["Hello world.", "This is fine!"]);
        expect(sentences("A. B. C.")).toEqual(["A. B. C."]);
        expect(sentences("The value 2.5 is small. Done?")).toEqual(["The value 2.5 is small.", "Done?"]);
        expect(sentences("Wait... what?")).toEqual(["Wait...", "what?"]);
        expect(sentences("No terminal")).toEqual(["No terminal"]);
    });

    it("reconstructs the input and never emits empty sentences", () => {
        const text = "Dr. Smith paid 3.14 dollars, e.g. in coins. Was she late? No!";
        const parts = sentences(text);
        expect(parts.join(" ")).toBe(text.trim());
        parts.forEach((part) => expect(part.trim().length).toBeGreaterThan(0));
        expect(parts[parts.length - 1]?.endsWith("!")).toBe(true);
    });
});
