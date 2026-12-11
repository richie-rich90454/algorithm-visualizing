import { describe, expect, it } from "vitest";
import mod from "./cache-oblivious-lookahead-array";

type Frame = ReturnType<typeof mod.run> extends Generator<infer F> ? F : never;

function checkFrames(frames: Frame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.layout).toBe("grid");
        expect(frame.meta).toBeDefined();
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < lines; line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

function levelContents(frame: Frame): Map<number, number[]> {
    const levels = new Map<number, number[]>();
    for (const entity of frame.entities) {
        if (!/^L\d+-\d+$/.test(entity.id)) continue;
        const level = Number(entity.metadata.level);
        const items = levels.get(level) ?? [];
        items.push(Number(entity.value));
        levels.set(level, items);
    }
    return levels;
}

describe("Cache-Oblivious Lookahead Array", () => {
    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("keeps the inserted multiset, sorted, in power-of-two levels", () => {
        const values = [5, 1, 9, 3, 7, 2, 8, 6, 4];
        const frames = [...mod.run({ values, query: 7 })];
        const levels = levelContents(frames[frames.length - 1] as Frame);
        const flat: number[] = [];
        for (const items of levels.values()) {
            flat.push(...items);
        }
        expect(flat.slice().sort((a, b) => a - b)).toEqual(values.slice().sort((a, b) => a - b));
        for (const items of levels.values()) {
            expect(items).toEqual(items.slice().sort((a, b) => a - b));
            const size = items.length;
            expect(size > 0 && (size & (size - 1)) === 0).toBe(true);
        }
    });

    it("finds present values and reports absent ones", () => {
        const values = [3, 1, 3, 2, 8, 6, 8, 5];
        for (const query of [3, 6, 4, 100]) {
            const frames = [...mod.run({ values, query })];
            const last = frames[frames.length - 1];
            expect(Boolean(last?.meta.found)).toBe(values.includes(query));
        }
    });

    it("is deterministic for the same input", () => {
        const a = JSON.stringify([...mod.run(mod.defaultInput)]);
        const b = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(a).toBe(b);
    });
});
