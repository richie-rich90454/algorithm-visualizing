/**
 * homotopy-continuation.test.ts - Durand-Kerner oracle, frame shape, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./homotopy-continuation";
import type { VisualFrame } from "@/types";

const P = [-2, 2, 0, 1];

/** Independent root finder: Durand-Kerner on the target polynomial. */
function durandKerner(): Array<[number, number]> {
    const degree = P.length - 1;
    let roots: Array<[number, number]> = Array.from({ length: degree }, (_, i) => {
        const angle = (2 * Math.PI * i) / degree + 0.3;
        return [0.4 + 0.9 * Math.cos(angle), 0.9 * Math.sin(angle)];
    });
    const evalPoly = ([re, im]: [number, number]): [number, number] => {
        let acc: [number, number] = [0, 0];
        for (let i = P.length - 1; i >= 0; i -= 1) {
            const c = P[i]!;
            acc = [acc[0] * re - acc[1] * im + c, acc[0] * im + acc[1] * re];
        }
        return acc;
    };
    for (let iteration = 0; iteration < 200; iteration += 1) {
        roots = roots.map((zi, i) => {
            let denom: [number, number] = [1, 0];
            roots.forEach((zj, j) => {
                if (i === j) return;
                const dr = zi[0] - zj[0];
                const di = zi[1] - zj[1];
                denom = [denom[0] * dr - denom[1] * di, denom[0] * di + denom[1] * dr];
            });
            const value = evalPoly(zi);
            const den = denom[0] * denom[0] + denom[1] * denom[1];
            const qr = (value[0] * denom[0] + value[1] * denom[1]) / den;
            const qi = (value[1] * denom[0] - value[0] * denom[1]) / den;
            return [zi[0] - qr, zi[1] - qi] as [number, number];
        });
    }
    return roots;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(10);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBe(3);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("HomotopyContinuation", () => {
    it("lands on every root of the target polynomial", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        const roots = final.meta["roots"] as number[][];
        const residuals = final.meta["residuals"] as number[];

        const expected = durandKerner();
        expect(roots.length).toBe(3);
        for (const root of roots) {
            expect(root.length).toBe(2);
            const nearest = Math.min(
                ...expected.map((r) => Math.hypot(r[0] - root[0]!, r[1] - root[1]!)),
            );
            expect(nearest).toBeLessThan(1e-4);
        }
        // Paths stayed distinct.
        for (let i = 0; i < roots.length; i += 1) {
            for (let j = i + 1; j < roots.length; j += 1) {
                expect(
                    Math.hypot(roots[i]![0]! - roots[j]![0]!, roots[i]![1]! - roots[j]![1]!),
                ).toBeGreaterThan(1e-2);
            }
        }
        for (const residual of residuals) expect(residual).toBeLessThan(1e-6);
    });

    it("keeps the target residual small at the end of every step", () => {
        const frames = [...mod.run({ steps: 10 })];
        const corrected = frames.filter((frame) => frame.codeLineNumber === 3);
        expect(corrected.length).toBe(10);
        const last = corrected[corrected.length - 1]!;
        for (const residual of last.meta["residuals"] as number[])
            expect(residual).toBeLessThan(1e-6);
    });

    it("is deterministic and covers every pseudocode line", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second).toEqual(first);
        const covered = new Set(first.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(covered.has(line)).toBe(true);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
