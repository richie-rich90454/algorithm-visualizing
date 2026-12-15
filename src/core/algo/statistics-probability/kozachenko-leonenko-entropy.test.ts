/**
 * kozachenko-leonenko-entropy.test.ts - Neighbor-distance replay, Gaussian entropy.
 */

import { describe, expect, it } from "vitest";
import mod from "./kozachenko-leonenko-entropy";
import type { VisualFrame } from "@/types";

interface Input {
    count: number;
    k: number;
    seed: number;
}

function digamma(n: number): number {
    let sum = -0.5772156649015329;
    for (let j = 1; j < n; j += 1) sum += 1 / j;
    return sum;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Kozachenko-Leonenko Entropy", () => {
    it("replays the estimator from the exported points and neighbor distances", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1]!.meta;
        const points = final["points"] as Array<{ x: number; y: number }>;
        let sum = 0;
        for (let i = 0; i < points.length; i += 1) {
            const distances = points
                .map((p, j) => ({ j, d: Math.hypot(p.x - points[i]!.x, p.y - points[i]!.y) }))
                .filter((entry) => entry.j !== i)
                .sort((a, b) => a.d - b.d || a.j - b.j)
                .map((entry) => entry.d);
            sum += Math.log(distances[input.k - 1]!);
        }
        const expected = digamma(points.length) - digamma(input.k) + Math.log(Math.PI) + (2 / points.length) * sum;
        expect(Number(final["estimate"])).toBeCloseTo(expected, 10);
    });

    it("lands near the exact entropy of a two-dimensional standard normal", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const final = frames[frames.length - 1]!.meta;
        const exact = Math.log(2 * Math.PI * Math.E);
        expect(Number(final["estimate"])).toBeGreaterThan(exact - 0.6);
        expect(Number(final["estimate"])).toBeLessThan(exact + 0.6);
    });

    it("is deterministic and terminates cleanly", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});
