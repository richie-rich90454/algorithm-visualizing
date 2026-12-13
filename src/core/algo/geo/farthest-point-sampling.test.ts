/** farthest-point-sampling.test.ts - Independent brute-force sampler oracle. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./farthest-point-sampling";

type Point = [number, number];

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function final(input: unknown): VisualFrame {
    const fs = frames(input);
    return fs[fs.length - 1] as VisualFrame;
}

/** Independent O(k*n^2) reference implementation. */
function brute(points: Point[], count: number, start: number): number[] {
    const selected = [start];
    while (selected.length < count) {
        let best = -1;
        let bestDist = -Infinity;
        for (let i = 0; i < points.length; i += 1) {
            if (selected.includes(i)) {
                continue;
            }
            let nearest = Infinity;
            for (const s of selected) {
                nearest = Math.min(nearest, Math.hypot(
                    points[i][0] - points[s][0],
                    points[i][1] - points[s][1],
                ));
            }
            if (nearest > bestDist) {
                bestDist = nearest;
                best = i;
            }
        }
        if (best < 0) {
            break;
        }
        selected.push(best);
    }
    return selected;
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("point");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.entities.every((e) => Number.isFinite(e.x) && Number.isFinite(e.y))).toBe(true);
        seen.add(f.codeLineNumber ?? 0);
    });
    for (let line = 0; line < pc.length; line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

describe("Farthest Point Sampling", () => {
    it("matches a brute-force sampler on many inputs", () => {
        const points: Point[] = [
            [0, 0],
            [5, 0],
            [0, 5],
            [5, 5],
            [2, 3],
            [4, 1],
            [1, 4],
        ];
        for (const count of [1, 2, 3, 5, 7]) {
            for (const start of [0, 3, 6]) {
                const f = final({ points, count, start });
                expect(f.meta["selected"]).toEqual(brute(points, count, start));
            }
        }
    });

    it("handles oversized requests and clamps them to the point count", () => {
        const points: Point[] = [[0, 0], [1, 0], [0, 1]];
        const f = final({ points, count: 99, start: 2 });
        const selected = f.meta["selected"] as number[];
        expect(selected.length).toBe(3);
        expect(new Set(selected).size).toBe(3);
        expect(selected[0]).toBe(2);
    });

    it("is deterministic and terminates", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        expect(first.map((f) => f.description)).toEqual(second.map((f) => f.description));
        shapes(first);
        const g = mod.run(mod.defaultInput);
        let count = 0;
        for (const _f of g) count += 1;
        expect(g.next().done).toBe(true);
        expect(count).toBe(first.length);
    });
});
