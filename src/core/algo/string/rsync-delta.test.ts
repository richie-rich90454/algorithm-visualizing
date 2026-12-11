/** Delta reconstruction, frame shape, coverage, determinism, and termination for rsync. */
import { describe, expect, it } from "vitest";
import mod from "./rsync-delta";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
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

/**
 * Replay a delta against the base and check every instruction really applies
 * at its position, then return the reconstruction.
 */
function replay(delta: string[], base: string, target: string, blockSize: number): string {
    let pos = 0;
    let out = "";
    for (const item of delta) {
        if (item.startsWith("L:")) {
            const literal = item.slice(2);
            expect(literal.length).toBe(1);
            expect(target[pos]).toBe(literal);
            out += literal;
            pos += 1;
        } else {
            const index = Number(item.slice(2));
            const block = base.slice(index * blockSize, (index + 1) * blockSize);
            expect(block.length).toBeGreaterThan(0);
            expect(target.slice(pos, pos + block.length)).toBe(block);
            out += block;
            pos += block.length;
        }
    }
    expect(pos).toBe(target.length);
    return out;
}

describe("Rsync Delta", () => {
    const cases: Array<{ base: string; target: string; blockSize: number }> = [
        { base: "ABCDEFGHIJKLMNOP", target: "ABCDxxIJKLMNOPyy", blockSize: 4 },
        { base: "the quick brown fox", target: "the quick brown fox", blockSize: 3 },
        { base: "banana", target: "bandana", blockSize: 2 },
        { base: "abcabcabc", target: "xyz", blockSize: 4 },
        { base: "same", target: "same", blockSize: 1 },
        { base: "abcdef", target: "abcdefg", blockSize: 1 },
    ];
    for (const { base, target, blockSize } of cases) {
        it(`rebuilds ${JSON.stringify(target)} from ${JSON.stringify(base)}`, () => {
            const frames = [...mod.run({ base, target, blockSize })];
            checkFrames(frames, base === "ABCDEFGHIJKLMNOP");
            const final = frames[frames.length - 1]?.meta;
            const delta = final?.["delta"] as string[];
            expect(replay(delta, base, target, blockSize)).toBe(target);
            expect(final?.["literals"]).toBe(delta.filter((item) => item.startsWith("L:")).length);
            expect(final?.["blockRefs"]).toBe(delta.filter((item) => item.startsWith("B:")).length);
        });
    }

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second.map((frame) => frame.meta)).toEqual(first.map((frame) => frame.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
