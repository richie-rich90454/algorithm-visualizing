/** Odd-part oracle, independent path reconstruction, geometry checks, and determinism. */
import { describe, expect, it } from "vitest";
import mod from "./paperfolding-sequence";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
        const ids = new Set(frame.entities.map((entity) => entity.id));
        frame.edges.forEach((edge) => {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        });
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function oracleFolds(count: number): number[] {
    const out: number[] = [];
    for (let i = 1; i <= count; i += 1) {
        let odd = i;
        while (odd % 2 === 0) odd /= 2;
        out.push(odd % 4 === 1 ? 1 : 0);
    }
    return out;
}

function oraclePath(folds: number[]): Array<[number, number]> {
    const directions: Array<[number, number]> = [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
    ];
    const path: Array<[number, number]> = [[0, 0]];
    let direction = 0;
    for (const fold of folds) {
        direction = (direction + (fold === 1 ? 1 : 3)) % 4;
        const [dx, dy] = directions[direction] as [number, number];
        const [x, y] = path[path.length - 1] as [number, number];
        path.push([x + dx, y + dy]);
    }
    return path;
}

describe("Paperfolding Sequence", () => {
    for (const segments of [8, 16, 32]) {
        it(`matches the odd-part oracle for ${segments} segments`, () => {
            const frames = [...mod.run({ segments })];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta;
            const folds = meta?.["folds"] as number[];
            const expectedFolds = oracleFolds(segments - 1);
            expect(folds).toEqual(expectedFolds);

            const path = meta?.["path"] as Array<[number, number]>;
            expect(path).toEqual(oraclePath(expectedFolds));
            expect(path.length).toBe(segments);
            for (let i = 1; i < path.length; i += 1) {
                const [x1, y1] = path[i - 1] as [number, number];
                const [x2, y2] = path[i] as [number, number];
                expect(Math.abs(x1 - x2) + Math.abs(y1 - y2)).toBe(1);
            }
        });
    }

    it("reports the true bounding box", () => {
        const frames = [...mod.run({ segments: 64 })];
        const meta = frames[frames.length - 1]?.meta;
        const path = meta?.["path"] as Array<[number, number]>;
        const box = meta?.["boundingBox"] as { minX: number; maxX: number; minY: number; maxY: number };
        expect(box.minX).toBe(Math.min(...path.map(([x]) => x)));
        expect(box.maxX).toBe(Math.max(...path.map(([x]) => x)));
        expect(box.minY).toBe(Math.min(...path.map(([, y]) => y)));
        expect(box.maxY).toBe(Math.max(...path.map(([, y]) => y)));
    });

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
