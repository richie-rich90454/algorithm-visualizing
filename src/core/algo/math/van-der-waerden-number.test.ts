/** Van der Waerden number checked against exhaustive coloring. */
import { describe, expect, it } from "vitest";
import mod from "./van-der-waerden-number";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage: boolean): void {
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
        const ids = frame.entities.map((entity) => entity.id);
        expect(new Set(ids).size).toBe(ids.length);
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

/** Independent oracle: does this coloring contain a monochromatic k-term progression? */
function hasMonochromaticProgression(coloring: number[], k: number): boolean {
    const n = coloring.length;
    for (let start = 0; start < n; start += 1) {
        for (let gap = 1; start + (k - 1) * gap < n; gap += 1) {
            const color = coloring[start];
            let same = true;
            for (let t = 1; t < k; t += 1) {
                if (coloring[start + t * gap] !== color) {
                    same = false;
                    break;
                }
            }
            if (same) return true;
        }
    }
    return false;
}

/** Independent oracle: brute force W(k, r) for small arguments. */
function bruteForceW(k: number, colors: number, limit: number): number {
    for (let n = 1; n <= limit; n += 1) {
        const total = colors ** n;
        let colorable = false;
        for (let code = 0; code < total && !colorable; code += 1) {
            let rest = code;
            const coloring = new Array<number>(n);
            for (let j = n - 1; j >= 0; j -= 1) {
                coloring[j] = (rest % colors) + 1;
                rest = Math.floor(rest / colors);
            }
            if (!hasMonochromaticProgression(coloring, k)) colorable = true;
        }
        if (!colorable) return n;
    }
    return -1;
}

describe("Van der Waerden Number", () => {
    it("finds W(3, 2) = 9", () => {
        const frames = [...mod.run({ k: 3, colors: 2 })];
        checkFrames(frames, true);
        expect(frames[frames.length - 1]?.meta.W).toBe(9);
        expect(bruteForceW(3, 2, 12)).toBe(9);
    });

    it("finds W(2, 2) = 3", () => {
        const frames = [...mod.run({ k: 2, colors: 2 })];
        checkFrames(frames, false);
        expect(frames[frames.length - 1]?.meta.W).toBe(bruteForceW(2, 2, 6));
        expect(frames[frames.length - 1]?.meta.W).toBe(3);
    });

    it("keeps the certificate coloring of N-1 progression-free", () => {
        const frames = [...mod.run({ k: 3, colors: 2 })];
        const final = frames[frames.length - 1];
        const certificate = final?.meta.certificate as number[];
        expect(certificate).toHaveLength(8);
        expect(hasMonochromaticProgression(certificate, 3)).toBe(false);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(JSON.stringify(second.map((frame) => frame.meta))).toBe(
            JSON.stringify(first.map((frame) => frame.meta)),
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
