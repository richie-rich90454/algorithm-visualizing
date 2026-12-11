/**
 * hydraulic-erosion-droplet.test.ts – mass conservation, non-negativity, flat
 * terrain, frame shape, termination and determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./hydraulic-erosion-droplet";
import type { VisualFrame } from "@/types";

function finalHeights(frames: VisualFrame[]): number[][] {
    const last = frames[frames.length - 1];
    const rows = Number(last?.meta["rows"] ?? 0);
    const cols = Number(last?.meta["cols"] ?? 0);
    const out = Array.from({ length: rows }, () => Array.from({ length: cols }, () => 0));
    for (const entity of last?.entities ?? []) {
        out[Number(entity.metadata["row"])]![Number(entity.metadata["col"])] = Number(
            entity.metadata["height"],
        );
    }
    return out;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(
        mod.pseudocode?.length ?? 0,
    );
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.edges).toEqual([]);
    });
}

describe("HydraulicErosionDroplet", () => {
    it("conserves total height", () => {
        const input = mod.defaultInput as { height: number[][] };
        const before = input.height.flat().reduce((a, b) => a + b, 0);
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const after = finalHeights(frames)
            .flat()
            .reduce((a, b) => a + b, 0);
        expect(after).toBeCloseTo(before, 4);
        expect(Number(frames[frames.length - 1]?.meta["totalHeight"])).toBeCloseTo(before, 9);
    });

    it("keeps every height non-negative", () => {
        for (const row of finalHeights([...mod.run(mod.defaultInput)])) {
            for (const value of row) expect(value).toBeGreaterThanOrEqual(-1e-12);
        }
    });

    it("leaves flat terrain unchanged", () => {
        const flat = Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => 0.5));
        const frames = [...mod.run({ height: flat, droplets: 8, lifetime: 12, seed: 3 })];
        for (const row of finalHeights(frames)) {
            for (const value of row) expect(value).toBeCloseTo(0.5, 12);
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(finalHeights(first)).toEqual(finalHeights(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
