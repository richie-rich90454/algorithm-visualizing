/** Subset-product oracle, frame shape, determinism, and termination for Newton. */
import { describe, expect, it } from "vitest";
import mod from "./newton-identities";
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
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

/** Independent oracle: multiply (x - r) one root at a time. */
function elementary(roots: number[]): number[] {
    const e = new Array<number>(roots.length + 1).fill(0);
    e[0] = 1;
    for (const root of roots) {
        for (let k = roots.length; k >= 1; k -= 1) {
            e[k] = (e[k] ?? 0) + (e[k - 1] ?? 0) * root;
        }
    }
    return e;
}

describe("Newton's Identities", () => {
    it("matches the subset-product oracle", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const last = frames[frames.length - 1] as VisualFrame;
        const e = last.meta["e"] as number[];
        expect(e).toEqual(elementary([1, 2, 3]));
    });

    it("produces the known values for roots 1, 2, 3", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const e = (frames[frames.length - 1] as VisualFrame).meta["e"] as number[];
        expect(e).toEqual([1, 6, 11, 6]);
    });

    it("agrees with the oracle on negative and repeated roots", () => {
        for (const roots of [[-2, 0, 5], [4, 4], [-1, -1, -1], []]) {
            const frames = [...mod.run({ roots })];
            const e = (frames[frames.length - 1] as VisualFrame).meta["e"] as number[];
            expect(e.length).toBe(roots.length + 1);
            e.forEach((value, k) => expect(Math.abs(value - (elementary(roots)[k] ?? 0))).toBeLessThan(1e-9));
        }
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
