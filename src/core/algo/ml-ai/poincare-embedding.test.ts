/**
 * poincare-embedding.test.ts - Hyperbolic distance properties (symmetry,
 * triangle inequality, origin identity), disk containment, loss decrease,
 * frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./poincare-embedding";
import type { VisualFrame } from "@/types";

type Vec = [number, number];

function hyp(u: Vec, v: Vec): number {
    const a = 1 - (u[0] * u[0] + u[1] * u[1]);
    const b = 1 - (v[0] * v[0] + v[1] * v[1]);
    const dx = u[0] - v[0];
    const dy = u[1] - v[1];
    return Math.acosh(1 + (2 * (dx * dx + dy * dy)) / (a * b));
}

function pointOf(frame: VisualFrame, index: number): Vec {
    const entity = frame.entities[index];
    const value = entity?.value as number[];
    return [value[0] ?? 0, value[1] ?? 0];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(7);
        expect(frame.edges.length).toBe(6);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("PoincareEmbedding", () => {
    it("keeps every point inside the disk and lowers the loss", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1];
        for (let index = 0; index < 7; index += 1) {
            const p = pointOf(final, index);
            expect(Math.hypot(p[0], p[1])).toBeLessThan(1);
        }
        const losses = frames
            .filter((frame) => frame.codeLineNumber === 3)
            .map((frame) => Number(frame.meta["loss"]));
        const first = losses[0] ?? 0;
        const last = losses[losses.length - 1] ?? 0;
        expect(last).toBeLessThan(first);
    });

    it("satisfies symmetry, the origin identity, and the triangle inequality", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1] as VisualFrame;
        const points = [0, 1, 2, 3, 4].map((index) => pointOf(final, index));
        for (let i = 0; i < points.length; i += 1) {
            for (let j = 0; j < points.length; j += 1) {
                const p = points[i] as Vec;
                const q = points[j] as Vec;
                expect(hyp(p, q)).toBeCloseTo(hyp(q, p), 10);
            }
        }
        const origin: Vec = [0, 0];
        for (const p of points) {
            const radius = Math.hypot(p[0], p[1]);
            expect(hyp(origin, p)).toBeCloseTo(2 * Math.atanh(radius), 10);
        }
        for (let i = 0; i < points.length; i += 1) {
            for (let j = 0; j < points.length; j += 1) {
                for (let k = 0; k < points.length; k += 1) {
                    const a = points[i] as Vec;
                    const b = points[j] as Vec;
                    const c = points[k] as Vec;
                    expect(hyp(a, c)).toBeLessThanOrEqual(hyp(a, b) + hyp(b, c) + 1e-9);
                }
            }
        }
    });

    it("is deterministic across runs", () => {
        expect([...mod.run(mod.defaultInput)]).toEqual([...mod.run(mod.defaultInput)]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(34);
        expect(generator.next().done).toBe(true);
    });
});
