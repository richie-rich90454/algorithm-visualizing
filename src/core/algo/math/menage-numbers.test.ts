/** Brute-force seating count, frame shape, coverage, and determinism for menage numbers. */
import { describe, expect, it } from "vitest";
import mod from "./menage-numbers";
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

/** Enumerate wife-in-gap permutations and reject any wife next to her husband. */
function brute(n: number): number {
    const gaps = Array.from({ length: n }, (_v, i) => i);
    let count = 0;
    const permute = (prefix: number[], rest: number[]): void => {
        if (rest.length === 0) {
            const ok = prefix.every((wife, gap) => wife !== gap && wife !== (gap + 1) % n);
            if (ok) count += 1;
            return;
        }
        rest.forEach((wife, index) => {
            const nextRest = rest.slice(0, index).concat(rest.slice(index + 1));
            permute([...prefix, wife], nextRest);
        });
    };
    permute([], gaps);
    return count;
}

describe("Menage Numbers", () => {
    const expected: Array<[number, number]> = [
        [3, 1],
        [4, 2],
        [5, 13],
        [6, 80],
    ];
    for (const [n, value] of expected) {
        it(`counts ${value} spouse-free seatings for n = ${n}`, () => {
            const frames = [...mod.run({ n })];
            checkFrames(frames);
            expect(frames[frames.length - 1]?.meta["count"]).toBe(value);
            expect(brute(n)).toBe(value);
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
