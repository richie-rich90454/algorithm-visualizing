/**
 * thin-plate-spline-warp.test.ts – Interpolation property, affine reproduction
 * property, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./thin-plate-spline-warp";

type Vec = [number, number];

function framesFor(input: unknown) {
    const frames = [];
    const gen = mod.run(input);
    for (let guard = 0; guard < 20000; guard += 1) {
        const result = gen.next();
        if (result.done) break;
        frames.push(result.value);
    }
    expect(frames.length).toBeLessThan(20000);
    return frames;
}

function finalGrid(input: unknown) {
    const frames = framesFor(input);
    const last = frames[frames.length - 1]!;
    return last.entities
        .filter((entity) => entity.id.startsWith("g-"))
        .map((entity) => ({
            gx: entity.metadata.gx as number,
            gy: entity.metadata.gy as number,
            value: entity.value as Vec,
        }));
}

describe("Thin-Plate Spline Warp", () => {
    it("interpolates every control correspondence exactly", () => {
        const { controls, targets } = mod.defaultInput as { controls: Vec[]; targets: Vec[] };
        const grid = finalGrid(mod.defaultInput);
        controls.forEach((control, i) => {
            const cell = grid.find((entry) => entry.gx === control[0] && entry.gy === control[1]);
            expect(cell).toBeDefined();
            expect(cell!.value[0]).toBeCloseTo(targets[i]![0], 6);
            expect(cell!.value[1]).toBeCloseTo(targets[i]![1], 6);
        });
    });

    it("reproduces an affine target configuration everywhere", () => {
        const controls: Vec[] = [
            [0, 0],
            [4, 0],
            [4, 4],
            [0, 4],
            [2, 2],
        ];
        const A: [number, number, number, number] = [1.5, -0.3, 0.4, 0.8];
        const b: Vec = [1, -2];
        const targets = controls.map<Vec>(([x, y]) => [
            A[0] * x + A[1] * y + b[0],
            A[2] * x + A[3] * y + b[1],
        ]);
        const grid = finalGrid({ controls, targets });
        expect(grid.length).toBe(49);
        for (const entry of grid) {
            const expectedX = A[0] * entry.gx + A[1] * entry.gy + b[0];
            const expectedY = A[2] * entry.gx + A[3] * entry.gy + b[1];
            expect(entry.value[0]).toBeCloseTo(expectedX, 6);
            expect(entry.value[1]).toBeCloseTo(expectedY, 6);
        }
    });

    it("handles a control set that does not match the default size", () => {
        const controls: Vec[] = [
            [0, 0],
            [3, 0],
            [0, 3],
        ];
        const frames = framesFor({ controls });
        expect(frames.length).toBeGreaterThan(0);
        expect(finalGrid({ controls }).length).toBe(49);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesFor(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(50);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber!);
            expect(frame.layout).toBe("point");
            for (const entity of frame.entities) {
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
                expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
            }
        });
        expect(referenced.size).toBe(mod.pseudocode!.length);
    });

    it("is deterministic and terminates", () => {
        const first = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        const second = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(500);
    });
});
