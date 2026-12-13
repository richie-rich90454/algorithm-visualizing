/**
 * bezier-curve-intersection.test.ts – Dense-sampling oracle, frame shape, termination.
 */
import { describe, expect, it } from "vitest";
import mod from "./bezier-curve-intersection";

type Pt = [number, number];
type Cubic = [Pt, Pt, Pt, Pt];

const A: Cubic = [
    [0, 0],
    [2, 9],
    [8, 9],
    [10, 0],
];
const B: Cubic = [
    [0, 7],
    [3, -3],
    [7, -3],
    [10, 7],
];

function evalCubic(c: Cubic, t: number): Pt {
    const mt = 1 - t;
    return [
        mt ** 3 * c[0][0] + 3 * mt ** 2 * t * c[1][0] + 3 * mt * t ** 2 * c[2][0] + t ** 3 * c[3][0],
        mt ** 3 * c[0][1] + 3 * mt ** 2 * t * c[1][1] + 3 * mt * t ** 2 * c[2][1] + t ** 3 * c[3][1],
    ];
}

function samples(c: Cubic, n = 3000): Pt[] {
    return Array.from({ length: n + 1 }, (_, i) => evalCubic(c, i / n));
}

function minDist(p: Pt, pts: Pt[]): number {
    let best = Number.POSITIVE_INFINITY;
    for (const q of pts) best = Math.min(best, Math.hypot(p[0] - q[0], p[1] - q[1]));
    return best;
}

function denseClusters(): Pt[] {
    const sa = samples(A);
    const sb = samples(B);
    const raw: Pt[] = [];
    for (const p of sa) {
        for (const q of sb) {
            if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.05) {
                raw.push([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
            }
        }
    }
    const clusters: Pt[] = [];
    for (const p of raw) {
        if (!clusters.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.2)) clusters.push(p);
    }
    return clusters;
}

function frames() {
    return Array.from(mod.run(mod.defaultInput));
}

describe("BezierCurveIntersection", () => {
    it("emits well-formed frames and terminates", () => {
        const all = frames();
        expect(all.length).toBeGreaterThan(2);
        all.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? -1).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.layout).toBe("graph");
        });
    });

    it("places every reported hit on both curves", () => {
        const all = frames();
        const last = all[all.length - 1];
        const hits = (last?.entities ?? []).filter((e) => e.id.startsWith("hit-"));
        expect(hits.length).toBeGreaterThan(0);
        const sa = samples(A);
        const sb = samples(B);
        for (const hit of hits) {
            const p: Pt = [hit.x, hit.y];
            expect(minDist(p, sa)).toBeLessThan(0.02);
            expect(minDist(p, sb)).toBeLessThan(0.02);
        }
    });

    it("finds the same number of intersections as dense sampling", () => {
        const all = frames();
        const last = all[all.length - 1];
        const hits = (last?.entities ?? []).filter((e) => e.id.startsWith("hit-"));
        const clusters = denseClusters();
        expect(clusters.length).toBeGreaterThan(0);
        expect(hits.length).toBe(clusters.length);
        for (const c of clusters) {
            expect(
                hits.some((h) => Math.hypot(h.x - c[0], h.y - c[1]) < 0.2),
            ).toBe(true);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(frames()));
    });
});
