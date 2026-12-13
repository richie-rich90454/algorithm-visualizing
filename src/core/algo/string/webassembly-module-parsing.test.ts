/** Hand-decoded modules, frame shape, determinism, and termination for WebAssembly. */
import { describe, expect, it } from "vitest";
import mod from "./webassembly-module-parsing";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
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

describe("WebAssembly Module Parsing", () => {
    it("decodes the default custom section", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const last = frames[frames.length - 1];
        expect(last?.meta["sections"]).toEqual([{ id: 0, size: 3, name: "hi" }]);
    });

    it("accepts a minimal empty module", () => {
        const frames = [...mod.run({ hex: "0061736d01000000" })];
        checkFrames(frames, false);
        expect(frames[frames.length - 1]?.meta["sections"]).toEqual([]);
    });

    it("rejects malformed hex without throwing", () => {
        const frames = [...mod.run({ hex: "zzz" })];
        expect(frames.length).toBeGreaterThan(0);
        expect(frames[0]?.description).toContain("malformed");
    });

    it("flags a wrong magic number", () => {
        const frames = [...mod.run({ hex: "ffffffff01000000" })];
        expect(frames[0]?.meta["magicOk"]).toBe(false);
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
