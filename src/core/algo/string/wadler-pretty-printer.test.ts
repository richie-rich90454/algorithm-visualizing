/** Width, flattening, indentation, and monotonicity properties, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./wadler-pretty-printer";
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

function render(width: number, value?: unknown): string {
    const frames = [...mod.run({ width, value })];
    checkFrames(frames, false);
    return String(frames[frames.length - 1]?.meta["output"] ?? "");
}

const sample = { name: "opencode", tags: ["algorithms", "visualization", "string"], nested: { a: 1, b: [2, 3] } };

describe("Wadler Pretty Printer", () => {
    it("respects the page width", () => {
        for (const width of [24, 30, 40, 60]) {
            const output = render(width, sample);
            for (const lineText of output.split("\n")) {
                expect(lineText.length).toBeLessThanOrEqual(width);
            }
        }
    });

    it("only changes whitespace, never content", () => {
        const flat = render(1000, sample);
        expect(flat).not.toContain("\n");
        for (const width of [20, 40, 60]) {
            expect(render(width, sample).replace(/\s+/g, " ")).toBe(flat.replace(/\s+/g, " "));
        }
    });

    it("flattens small documents that fit", () => {
        expect(render(100, [1, 2, 3])).toBe("[ 1, 2, 3 ]");
        expect(render(5, [1, 2, 3])).toContain("\n");
    });

    it("indents continuation lines with even depths", () => {
        const output = render(24, sample);
        for (const lineText of output.split("\n").slice(1)) {
            const indent = lineText.length - lineText.trimStart().length;
            expect(indent % 2).toBe(0);
        }
    });

    it("uses fewer lines as the width grows", () => {
        const lines = (width: number): number => render(width, sample).split("\n").length;
        expect(lines(20)).toBeGreaterThanOrEqual(lines(40));
        expect(lines(40)).toBeGreaterThanOrEqual(lines(80));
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
