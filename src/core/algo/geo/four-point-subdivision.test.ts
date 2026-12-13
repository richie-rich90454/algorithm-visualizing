/**
 * four-point-subdivision.test.ts – Independent oracle, frame shape, termination, determinism.
 */
import { describe, expect, it } from "vitest";
import mod from "./four-point-subdivision";

type Pt = [number, number];

const INPUT: Pt[] = [
    [2, 0],
    [6, 1],
    [8, 5],
    [5, 8],
    [1, 7],
    [-1, 3],
];

function oracle(points: Pt[]): Pt[] {
    const out: Pt[] = [];
    const n = points.length;
    for (let i = 0; i < n; i += 1) {
        const p0 = points[(i - 1 + n) % n];
        const p1 = points[i];
        const p2 = points[(i + 1) % n];
        const p3 = points[(i + 2) % n];
        out.push([p1[0], p1[1]]);
        out.push([
            (-p0[0] + 9 * p1[0] + 9 * p2[0] - p3[0]) / 16,
            (-p0[1] + 9 * p1[1] + 9 * p2[1] - p3[1]) / 16,
        ]);
    }
    return out;
}

function frames() {
    return Array.from(mod.run({ points: INPUT, levels: 1 }));
}

describe("FourPointSubdivision", () => {
    it("emits well-formed frames and terminates", () => {
        const all = frames();
        expect(all.length).toBeGreaterThan(1);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? -1).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("graph");
        });
    });

    it("matches an independent one-level oracle", () => {
        const all = frames();
        const last = all[all.length - 1];
        const expected = oracle(INPUT);
        const got = (last?.entities ?? []).map((e) => [e.x, e.y] as Pt);
        expect(got.length).toBe(expected.length);
        expected.forEach((p, i) => {
            expect(got[i]?.[0]).toBeCloseTo(p[0], 12);
            expect(got[i]?.[1]).toBeCloseTo(p[1], 12);
        });
    });

    it("keeps every original point", () => {
        const all = frames();
        const last = all[all.length - 1];
        const got = (last?.entities ?? []).map((e) => [e.x, e.y] as Pt);
        INPUT.forEach((p, i) => {
            expect(got[2 * i]?.[0]).toBeCloseTo(p[0], 12);
            expect(got[2 * i]?.[1]).toBeCloseTo(p[1], 12);
        });
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
