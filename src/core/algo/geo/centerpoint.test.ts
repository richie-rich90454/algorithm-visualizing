/**
 * centerpoint.test.ts – Companion test for maximum halfspace depth.
 */

import { describe, expect, it } from "vitest";
import mod from "./centerpoint";

type Pt = [number, number];

function finalFrame(input: unknown) {
    let last;
    for (const frame of mod.run(input)) {
        last = frame;
    }
    if (!last) throw new Error("no frames");
    return last;
}

/** Independent depth computation by rotating a line through p. */
function depthOf(p: Pt, points: Pt[]): number {
    const distance = (q: Pt): number => Math.hypot(q[0] - p[0], q[1] - p[1]);
    const onCandidate = points.some((q) => distance(q) < 1e-12);
    const angles: number[] = [];
    for (const q of points) {
        if (distance(q) < 1e-12) continue;
        let a = Math.atan2(q[1] - p[1], q[0] - p[0]);
        if (a < 0) a += 2 * Math.PI;
        angles.push(a);
    }
    const extra = onCandidate ? 1 : 0;
    if (angles.length === 0) return extra;
    let best = angles.length + extra;
    for (const theta of angles) {
        let left = 0;
        for (const a of angles) {
            let delta = a - theta;
            if (delta <= 0) delta += 2 * Math.PI;
            if (delta <= Math.PI + 1e-12) left += 1;
        }
        const right = angles.length - left;
        best = Math.min(best, Math.min(left, right) + extra);
    }
    return best;
}

describe("Centerpoint", () => {
    it("yields well-formed frames", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
        expect(first.value?.layout).toBe("point");
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(8);
        }
    });

    it("reports a point whose independent depth equals the reported best", () => {
        const points = (mod.defaultInput as { points: Pt[] }).points;
        const last = finalFrame(mod.defaultInput);
        const bestNode = last.entities.find((e) => e.id === "best");
        expect(bestNode).toBeDefined();
        const bestPoint = bestNode?.value as Pt;
        const reported = Number(last.meta["bestDepth"]);
        expect(depthOf(bestPoint, points)).toBe(reported);
        expect(reported).toBeGreaterThanOrEqual(Math.ceil(points.length / 3));
        for (const p of points) {
            expect(depthOf(p, points)).toBeLessThanOrEqual(reported);
        }
    });

    it("finds depth two at the center of a square", () => {
        const square: Pt[] = [
            [0, 0],
            [1, 0],
            [1, 1],
            [0, 1],
        ];
        const last = finalFrame({ points: square });
        expect(Number(last.meta["bestDepth"])).toBe(2);
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => f.description);
        const b = [...mod.run(mod.defaultInput)].map((f) => f.description);
        expect(a).toEqual(b);
        expect(a.length).toBeGreaterThan(0);
    });
});
