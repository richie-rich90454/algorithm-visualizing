/** merkle-mountain-range.test.ts - Independent root reference, peak heights, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./merkle-mountain-range";
import type { VisualFrame } from "@/types";

function fnv1a(text: string): string {
    let h = 0x811c9dc5;
    for (let i = 0; i < text.length; i += 1) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, "0");
}

const leafHash = (value: number): string => fnv1a(`leaf:${value}`);
const pairHash = (left: string, right: string): string => fnv1a(`${left}|${right}`);

/** Hash a perfect subtree of the given power-of-two size. */
function perfectHash(values: number[], start: number, size: number): string {
    if (size === 1) return leafHash(values[start] ?? 0);
    const half = size / 2;
    return pairHash(perfectHash(values, start, half), perfectHash(values, start + half, half));
}

/** Reference root built from the binary decomposition of the leaf count. */
function referenceRoot(values: number[], count: number): string {
    const peaks: string[] = [];
    let offset = 0;
    for (let bit = 30; bit >= 0; bit -= 1) {
        const size = 1 << bit;
        if ((count & size) !== 0) {
            peaks.push(perfectHash(values, offset, size));
            offset += size;
        }
    }
    let acc = peaks[peaks.length - 1] ?? fnv1a("empty");
    for (let i = peaks.length - 2; i >= 0; i -= 1) acc = pairHash(peaks[i]!, acc);
    return acc;
}

/** Peak heights are the set bits of the leaf count, largest first. */
function referenceHeights(count: number): number[] {
    const heights: number[] = [];
    for (let bit = 30; bit >= 0; bit -= 1) if ((count & (1 << bit)) !== 0) heights.push(bit);
    return heights;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("MerkleMountainRange", () => {
    const leaves = [3, 1, 4, 1, 5, 9, 2];

    it("matches an independent root for every prefix length", () => {
        for (let count = 1; count <= leaves.length; count += 1) {
            const frames = [...mod.run({ leaves: leaves.slice(0, count) })];
            checkFrames(frames);
            const last = frames[frames.length - 1]!.meta;
            expect(last["root"]).toBe(referenceRoot(leaves, count));
            expect(last["heights"]).toEqual(referenceHeights(count));
            expect(last["leaves"]).toBe(count);
        }
    });

    it("keeps peak heights strictly decreasing with a valid root at every frame", () => {
        const frames = [...mod.run({ leaves })];
        checkFrames(frames);
        for (const frame of frames) {
            const heights = frame.meta["heights"] as number[];
            const settled = frame.codeLineNumber === 5 || frame.codeLineNumber === 6;
            if (settled) {
                for (let i = 1; i < heights.length; i += 1)
                    expect(heights[i - 1]!).toBeGreaterThan(heights[i]!);
            }
            expect(typeof frame.meta["root"]).toBe("string");
            expect(String(frame.meta["root"]).length).toBe(8);
        }
    });

    it("exercises every pseudocode line in the default run", () => {
        const lines = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    });

    it("is deterministic for the same input", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
