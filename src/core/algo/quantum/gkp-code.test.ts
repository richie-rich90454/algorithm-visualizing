/** gkp-code.test.ts - Independent lattice snapping oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./gkp-code";
import type { VisualFrame } from "@/types";

const DELTA = Math.sqrt(Math.PI);

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(10);
    const covered = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(81);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        covered.add(frame.codeLineNumber as number);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(covered.has(line)).toBe(true);
    }
}

describe("GKP code (teaching model)", () => {
    it("matches nearest-lattice snapping and logical flags", () => {
        const input = mod.defaultInput as { errors: Array<{ q: number; p: number }> };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expectedFlags = input.errors.map((error) => {
            const residualQ =
                error.q * DELTA - Math.round((error.q * DELTA) / (2 * DELTA)) * 2 * DELTA;
            const residualP =
                error.p * DELTA - Math.round((error.p * DELTA) / (2 * DELTA)) * 2 * DELTA;
            expect(Math.abs(residualQ)).toBeLessThanOrEqual(DELTA);
            expect(Math.abs(residualP)).toBeLessThanOrEqual(DELTA);
            return Math.abs(residualQ) > DELTA / 2 || Math.abs(residualP) > DELTA / 2 ? 1 : 0;
        });
        const final = frames[frames.length - 1]?.meta;
        expect(final?.["logicalFlags"]).toEqual(expectedFlags);
        expect(final?.["logicalCount"]).toBe(expectedFlags.filter(Boolean).length);
        expect(expectedFlags.filter(Boolean).length).toBe(4);
    });

    it("keeps every syndrome inside half a cell", () => {
        const frames = [...mod.run(mod.defaultInput)];
        for (const frame of frames) {
            if (frame.meta["qSyndrome"] === undefined) continue;
            expect(Math.abs(Number(frame.meta["qSyndrome"]))).toBeLessThanOrEqual(DELTA / 2 + 1e-9);
            expect(Math.abs(Number(frame.meta["pSyndrome"]))).toBeLessThanOrEqual(DELTA / 2 + 1e-9);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
