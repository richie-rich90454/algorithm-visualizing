/** Independent tableau enumeration, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./hook-length-formula";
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
        expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        const missing: number[] = [];
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) if (!lines.has(i)) missing.push(i);
        expect(missing).toEqual([]);
    }
}

// Independent oracle: remove one corner at a time and count the resulting shapes.
function countTableaux(shape: number[], memo = new Map<string, number>()): number {
    const total = shape.reduce((sum, row) => sum + row, 0);
    if (total === 0) return 1;
    const key = shape.join(",");
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    let count = 0;
    for (let row = 0; row < shape.length; row += 1) {
        if ((shape[row] ?? 0) === 0) continue;
        if (row < shape.length - 1 && shape[row] === shape[row + 1]) continue;
        const next = [...shape];
        next[row] = (next[row] ?? 0) - 1;
        while (next.length > 0 && next[next.length - 1] === 0) next.pop();
        count += countTableaux(next, memo);
    }
    memo.set(key, count);
    return count;
}

function computed(shape: number[]): number {
    const frames = [...mod.run({ shape })];
    return Number(frames[frames.length - 1]?.meta["count"] ?? -1);
}

describe("Hook-Length Formula", () => {
    it("matches known small tableaux counts", () => {
        expect(computed([1])).toBe(1);
        expect(computed([2, 2])).toBe(2);
        expect(computed([3, 2])).toBe(5);
        expect(computed([4])).toBe(1);
        expect(computed([2, 1])).toBe(2);
    });

    const shapes = [[1], [3], [2, 2], [3, 2], [4, 1], [3, 3, 1], [5, 3, 2], [4, 4, 2]];
    for (const shape of shapes) {
        it(`agrees with corner removal for (${shape.join(",")})`, () => {
            expect(computed(shape)).toBe(countTableaux(shape));
        });
    }

    it("has well-shaped frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("keeps every codeLineNumber inside the pseudocode range on tiny shapes", () => {
        checkFrames([...mod.run({ shape: [1] })], false);
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
