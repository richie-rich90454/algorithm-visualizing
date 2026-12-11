/** flash-translation-layer.test.ts - Map integrity, erase accounting, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./flash-translation-layer";
import type { VisualFrame } from "@/types";

const BLOCKS = 8;
const PAGES = 4;
const PHYSICAL = BLOCKS * PAGES;
const LOGICAL = 12;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(PHYSICAL);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("flash-translation-layer", () => {
    it("keeps the logical-to-physical map consistent", () => {
        const writes = 60;
        const frames = [...mod.run({ writes })];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta;
        const map = meta["map"] as Record<string, number>;
        const pageLogical = meta["pageLogical"] as number[];
        const logicalValue = meta["logicalValue"] as number[];

        expect(Object.keys(map).length).toBe(LOGICAL);
        const physical = new Set<number>();
        for (const [key, index] of Object.entries(map)) {
            const logical = Number(key);
            expect(index).toBeGreaterThanOrEqual(0);
            expect(index).toBeLessThan(PHYSICAL);
            expect(pageLogical[index]).toBe(logical);
            expect(physical.has(index)).toBe(false);
            physical.add(index);
        }
        for (let l = 0; l < LOGICAL; l += 1) {
            const lastWrite = l + LOGICAL * Math.floor((writes - 1 - l) / LOGICAL);
            expect(logicalValue[l]).toBe(lastWrite);
        }
        const valid = pageLogical.filter((v) => v >= 0).length;
        expect(valid).toBe(LOGICAL);
    });

    it("accounts for every erase as one garbage collection", () => {
        const frames = [...mod.run({ writes: 60 })];
        const meta = frames[frames.length - 1]!.meta;
        const erases = meta["erases"] as number[];
        const gcCount = Number(meta["gcCount"]);
        expect(gcCount).toBeGreaterThan(0);
        expect(erases.reduce((a, b) => a + b, 0)).toBe(gcCount);
        expect(erases.every((count) => count >= 0)).toBe(true);
    });

    it("is deterministic", () => {
        const first = [...mod.run({ writes: 40 })].map((f) => JSON.stringify(f.meta));
        const second = [...mod.run({ writes: 40 })].map((f) => JSON.stringify(f.meta));
        expect(second).toEqual(first);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
