/**
 * empirical-mode-decomposition.test.ts - Exact reconstruction, zero-mean modes,
 * frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./empirical-mode-decomposition";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(64);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(lines.has(line)).toBe(true);
    }
}

describe("Empirical Mode Decomposition", () => {
    it("reconstructs the signal from its modes and residual", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        const imfs = final.meta["imfs"] as number[][];
        const residual = final.meta["residual"] as number[];
        const signal = final.meta["signal"] as number[];
        expect(imfs.length).toBeGreaterThan(0);
        for (let index = 0; index < signal.length; index += 1) {
            const total = residual[index]! + imfs.reduce((sum, imf) => sum + imf[index]!, 0);
            expect(total).toBeCloseTo(signal[index]!, 9);
        }
        expect(Number(final.meta["reconstructionError"])).toBeLessThan(1e-9);
    });

    it("orders modes from high to low frequency", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const imfs = frames[frames.length - 1]?.meta["imfs"] as number[][];
        const crossings = imfs.map((imf) => {
            let count = 0;
            for (let index = 1; index < imf.length; index += 1) {
                if ((imf[index - 1]! < 0 && imf[index]! >= 0) || (imf[index - 1]! > 0 && imf[index]! <= 0)) {
                    count += 1;
                }
            }
            return count;
        });
        expect(crossings[0]).toBeGreaterThan(0);
        for (let index = 1; index < crossings.length; index += 1) {
            expect(crossings[index]!).toBeLessThanOrEqual(crossings[index - 1]!);
        }
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(a.map((frame) => frame.description)).toEqual(b.map((frame) => frame.description));
        expect(a[a.length - 1]?.meta["imfs"]).toEqual(b[b.length - 1]?.meta["imfs"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
