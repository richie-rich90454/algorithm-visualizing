/**
 * alternating-direction-implicit.test.ts - Harmonic oracle, boundary checks, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./alternating-direction-implicit";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], size: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(size * size);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.meta["rows"]).toBe(size);
        expect(frame.meta["cols"]).toBe(size);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Alternating direction implicit method", () => {
    it("converges to the harmonic extension x*y", () => {
        const frames = [...mod.run({ n: 4, iterations: 12, rho: 0.04 })];
        const size = 6;
        checkFrames(frames, size);
        const h = 1 / (size - 1);
        const final = frames[frames.length - 1];
        let worst = 0;
        for (const entity of final?.entities ?? []) {
            if (Number(entity.metadata["boundary"]) === 1) continue;
            const row = Number(entity.metadata["row"]);
            const col = Number(entity.metadata["col"]);
            const expected = row * h * (col * h);
            worst = Math.max(worst, Math.abs(Number(entity.value) - expected));
        }
        expect(worst).toBeLessThan(1e-2);
        expect(Number(final?.meta["residual"])).toBeLessThan(1e-2);
    });

    it("never changes a boundary value", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const size = 6;
        const h = 1 / (size - 1);
        for (const frame of frames) {
            for (const entity of frame.entities) {
                if (Number(entity.metadata["boundary"]) !== 1) continue;
                const row = Number(entity.metadata["row"]);
                const col = Number(entity.metadata["col"]);
                expect(Number(entity.value)).toBeCloseTo(row * h * (col * h), 12);
            }
        }
    });

    it("reduces the residual and reports the iteration count", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const residuals = frames
            .filter((frame) => frame.meta["iteration"] !== undefined)
            .map((frame) => Number(frame.meta["residual"]));
        const first = residuals[0] ?? 0;
        const last = residuals[residuals.length - 1] ?? 0;
        expect(first).toBeGreaterThan(0);
        expect(last).toBeLessThan(first);
        expect(Number(frames[frames.length - 1]?.meta["iteration"])).toBeGreaterThan(0);
    });

    it("references every pseudocode line on the default input", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
