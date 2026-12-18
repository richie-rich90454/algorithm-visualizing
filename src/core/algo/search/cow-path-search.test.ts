/**
 * cow-path-search.test.ts – Frame, determinism, and competitive-ratio checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./cow-path-search";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[], requireAllLines = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const referenced = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe("array");
        expect(frame.edges).toBeInstanceOf(Array);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.entities.length).toBeGreaterThan(0);
        for (const entity of frame.entities) expect(entity.type).toBe("cell");
        referenced.add(frame.codeLineNumber as number);
    });
    if (requireAllLines) {
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    }
}

describe("Cow-Path Search", () => {
    it("finds every target and respects the 9-competitive bound", () => {
        for (let target = -12; target <= 12; target += 1) {
            const frames = collect({ target });
            checkFrames(frames, target === 7);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(last.meta.found).toBe(true);
            expect(last.meta.position).toBe(target);
            if (target !== 0) {
                expect(Number(last.meta.distanceTraveled)).toBeLessThanOrEqual(
                    9 * Math.abs(target),
                );
            }
        }
    });

    it("is deterministic for the same input", () => {
        const a = collect(mod.defaultInput);
        const b = collect(mod.defaultInput);
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    });

    it("reports failure when the step budget runs out", () => {
        const frames = collect({ target: 1_000_000, maxSteps: 1000 });
        checkFrames(frames);
        const last = frames[frames.length - 1] as VisualFrame;
        expect(last.meta.found).toBe(false);
    });
});
