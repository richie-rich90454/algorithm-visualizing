/** Hand-computed sentence splits as an independent oracle, plus frame and termination checks. */
import { describe, expect, it } from "vitest";
import mod from "./sentence-boundary-detection";
import type { VisualFrame } from "@/types";

function frames(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function sentences(text: string): string[] {
    const final = frames({ text }).at(-1) as VisualFrame;
    return final.meta["sentences"] as string[];
}

describe("Sentence Boundary Detection", () => {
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

    it("matches hand-computed splits", () => {
        expect(sentences("Dr. Smith paid 3.50 dollars. He left!")).toEqual([
            "Dr. Smith paid 3.50 dollars.",
            "He left!",
        ]);
        expect(sentences("Really? Yes.")).toEqual(["Really?", "Yes."]);
        expect(sentences("No terminator here")).toEqual(["No terminator here"]);
        expect(sentences("A. Smith wrote it. Then left.")).toEqual(["A. Smith wrote it.", "Then left."]);
        expect(sentences("Wait... What?")).toEqual(["Wait...", "What?"]);
        expect(sentences("e.g. this works. Done.")).toEqual(["e.g. this works.", "Done."]);
        expect(sentences("Line one.\nLine two.")).toEqual(["Line one.", "Line two."]);
        expect(sentences("U.S.A. is here. Next.")).toEqual(["U.S.A. is here.", "Next."]);
    });

    it("returns non-empty sentences in text order", () => {
        const text = (mod.defaultInput as { text: string }).text;
        const parts = sentences(text);
        expect(parts.length).toBeGreaterThan(0);
        let cursor = 0;
        for (const part of parts) {
            expect(part.length).toBeGreaterThan(0);
            const found = text.indexOf(part, cursor);
            expect(found).toBeGreaterThanOrEqual(0);
            cursor = found + part.length;
        }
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
