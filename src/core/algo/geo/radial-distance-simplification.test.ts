import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./radial-distance-simplification";

type Pt = [number, number];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function finalKept(frames: VisualFrame[]): number[] {
    const last = frames[frames.length - 1];
    return (last?.entities ?? [])
        .filter((entity) => entity.state === "sorted")
        .map((entity) => Number(entity.metadata["index"] ?? 0));
}

describe("Radial Distance Simplification", () => {
    it("honors the spacing rule and keeps endpoints", () => {
        const cases: Array<{ points: Pt[]; tolerance: number }> = [
            {
                points: [
                    [0, 0],
                    [1, 0.2],
                    [2, 0.1],
                    [3, 0.3],
                    [4, 0.2],
                    [5, 0.4],
                    [6, 0.3],
                    [7, 0.5],
                    [8, 0.4],
                    [9, 0.6],
                    [9.5, 0.55],
                ],
                tolerance: 2.5,
            },
            {
                points: [
                    [0, 0],
                    [2, 0],
                    [4, 0],
                    [6, 1],
                    [8, 1],
                    [10, 1],
                    [11, 0],
                ],
                tolerance: 3,
            },
        ];
        for (const testCase of cases) {
            const frames = collect(testCase);
            const kept = finalKept(frames);
            expect(kept.length).toBeGreaterThanOrEqual(2);
            expect(kept[0]).toBe(0);
            expect(kept[kept.length - 1]).toBe(testCase.points.length - 1);
            for (let index = 1; index < kept.length; index += 1) {
                expect(kept[index]).toBeGreaterThan(kept[index - 1] ?? -1);
            }
            for (let index = 0; index < kept.length - 2; index += 1) {
                const a = testCase.points[kept[index] ?? 0] ?? [0, 0];
                const b = testCase.points[kept[index + 1] ?? 0] ?? [0, 0];
                expect(Math.hypot(b[0] - a[0], b[1] - a[1])).toBeGreaterThanOrEqual(
                    testCase.tolerance - 1e-6,
                );
            }
            const keptSet = new Set(kept);
            for (let index = 1; index < testCase.points.length - 1; index += 1) {
                if (keptSet.has(index)) continue;
                const anchor = [...kept].reverse().find((value) => value < index) ?? 0;
                const p = testCase.points[index] ?? [0, 0];
                const q = testCase.points[anchor] ?? [0, 0];
                expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeLessThan(
                    testCase.tolerance + 1e-6,
                );
            }
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(lines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
