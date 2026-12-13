/** Fisher-Yates checked against an independent reference shuffle. */
import { describe, expect, it } from "vitest";
import mod from "./fisher-yates-shuffle";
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

/** Independent reference: same splitmix32 source, but a differently written shuffle. */
function referenceShuffle(values: number[], seed: number): number[] {
    let state = seed >>> 0;
    const next = (): number => {
        state = (state + 0x9e3779b9) >>> 0;
        let z = state;
        z = Math.imul(z ^ (z >>> 16), 0x21f0aaad) >>> 0;
        z = Math.imul(z ^ (z >>> 15), 0x735a2d97) >>> 0;
        return (z ^ (z >>> 15)) >>> 0;
    };
    const result = [...values];
    for (let i = result.length - 1; i >= 1; i -= 1) {
        const j = Math.floor((next() / 2 ** 32) * (i + 1));
        const temp = result[i] as number;
        result[i] = result[j] as number;
        result[j] = temp;
    }
    return result;
}

describe("Fisher-Yates Shuffle", () => {
    it("matches the reference shuffle across seeds", () => {
        const values = [10, 20, 30, 40, 50, 60];
        for (let seed = 0; seed < 20; seed += 1) {
            const frames = [...mod.run({ values, seed })];
            checkFrames(frames, seed === 0);
            const result = frames[frames.length - 1]?.meta.result as number[];
            expect(result).toEqual(referenceShuffle(values, seed));
            expect([...result].sort((a, b) => a - b)).toEqual([...values].sort((a, b) => a - b));
        }
    });

    it("reaches every permutation of four values", () => {
        const values = [1, 2, 3, 4];
        const seen = new Set<string>();
        for (let seed = 0; seed < 500; seed += 1) {
            const frames = [...mod.run({ values, seed })];
            seen.add((frames[frames.length - 1]?.meta.result as number[]).join(","));
        }
        expect(seen.size).toBe(24);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.length).toBe(first.length);
        expect(second[second.length - 1]?.meta).toEqual(first[first.length - 1]?.meta);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
