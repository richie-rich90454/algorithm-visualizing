import { describe, expect, it } from "vitest";
import mod from "./tabulation-hashing";

type Frame = ReturnType<typeof mod.run> extends Generator<infer F> ? F : never;

function checkFrames(frames: Frame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(frames.length).toBeGreaterThan(2);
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

function finalHashes(frames: Frame[], keyCount: number): number[] {
    const last = frames[frames.length - 1];
    expect(last).toBeDefined();
    return Array.from({ length: keyCount }, (_, i) => {
        const cell = last?.entities.find((entity) => entity.id === `hash-${i}`);
        expect(cell).toBeDefined();
        return Number(cell?.value);
    });
}

describe("Tabulation Hashing", () => {
    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
    });

    it("matches a recomputation from the displayed tables", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames[frames.length - 1];
        const keyCells = last?.entities.filter((entity) => entity.id.startsWith("key-")) ?? [];
        const tableCells = last?.entities.filter((entity) => entity.id.startsWith("t-")) ?? [];
        expect(keyCells.length).toBe(4);
        for (let i = 0; i < keyCells.length; i += 1) {
            const key = Number(keyCells[i]?.value);
            const chunks = [(key >>> 8) & 15, (key >>> 4) & 15, key & 15];
            let expected = 0;
            chunks.forEach((chunk, table) => {
                const cell = tableCells.find((entity) => entity.id === `t-${table}-${chunk}`);
                expected ^= Number(cell?.value);
            });
            expect(finalHashes(frames, keyCells.length)[i]).toBe(expected);
        }
    });

    it("behaves like a uniform 8-bit function on pairs of keys", () => {
        const keys = Array.from({ length: 16 }, (_, i) => i);
        let collisions = 0;
        let trials = 0;
        for (let s = 0; s < 80; s += 1) {
            const frames = [...mod.run({ keys, seed: 1000 + s })];
            const hashes = finalHashes(frames, keys.length);
            for (let i = 0; i < hashes.length; i += 1) {
                for (let j = i + 1; j < hashes.length; j += 1) {
                    trials += 1;
                    if (hashes[i] === hashes[j]) {
                        collisions += 1;
                    }
                }
            }
        }
        const expected = trials / 256;
        const sigma = Math.sqrt(trials * (1 / 256) * (255 / 256));
        expect(Math.abs(collisions - expected)).toBeLessThan(4 * sigma + 1);
    });

    it("is deterministic for the same input", () => {
        const a = JSON.stringify([...mod.run(mod.defaultInput)]);
        const b = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(a).toBe(b);
    });
});
