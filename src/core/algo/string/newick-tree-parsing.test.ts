/** Hand-checked parses, frame shape, determinism, and termination for Newick. */
import { describe, expect, it } from "vitest";
import mod from "./newick-tree-parsing";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.entities.length).toBeGreaterThan(0);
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

describe("Newick Tree Parsing", () => {
    it("parses the default tree by hand", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const last = frames[frames.length - 1];
        expect(last?.meta["nodes"]).toBe(6);
        expect(last?.meta["leaves"]).toBe(4);
        expect(last?.meta["depth"]).toBe(2);
        expect(last?.meta["newick"]).toBe("(A:0.1,B:0.2,(C:0.3,D:0.4)E:0.5)F");
    });

    it("parses a flat two-leaf tree", () => {
        const frames = [...mod.run({ text: "(A,B);" })];
        checkFrames(frames, false);
        const last = frames[frames.length - 1];
        expect(last?.meta["nodes"]).toBe(3);
        expect(last?.meta["leaves"]).toBe(2);
        expect(last?.meta["depth"]).toBe(1);
        expect(last?.meta["newick"]).toBe("(A,B)");
    });

    it("handles an empty input without looping", () => {
        const frames = [...mod.run({ text: "" })];
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[frames.length - 1]?.meta["nodes"]).toBe(1);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((f) => f.meta)).toEqual(first.map((f) => f.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
