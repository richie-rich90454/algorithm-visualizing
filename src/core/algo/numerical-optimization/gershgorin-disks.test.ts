/** gershgorin-disks.test.ts - Eigenvalue containment on 2x2 matrices, dominance, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod from "./gershgorin-disks";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], n: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(n);
        expect(frame.meta["cols"]).toBe(n + 2);
        expect(frame.entities.length).toBe(n * (n + 2));
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

function contains(centers: number[], radii: number[], re: number, im: number): boolean {
    return centers.some((center, i) => Math.hypot(re - center, im) <= (radii[i] ?? 0) + 1e-9);
}

describe("Gershgorin Disks", () => {
    it("contains both eigenvalues of every 2x2 matrix", () => {
        let seed = 7;
        const rand = () => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 50; trial += 1) {
            const matrix = [
                [(rand() % 21) - 10, (rand() % 21) - 10],
                [(rand() % 21) - 10, (rand() % 21) - 10],
            ];
            const frames = [...mod.run({ matrix })];
            checkFrames(frames, 2);
            const final = frames.at(-1)!;
            const centers = final.meta["centers"] as number[];
            const radii = final.meta["radii"] as number[];
            const a = matrix[0]![0]!;
            const b = matrix[0]![1]!;
            const c = matrix[1]![0]!;
            const d = matrix[1]![1]!;
            const trace = a + d;
            const det = a * d - b * c;
            const disc = trace * trace - 4 * det;
            if (disc >= 0) {
                const s = Math.sqrt(disc);
                for (const lambda of [(trace + s) / 2, (trace - s) / 2]) {
                    expect(contains(centers, radii, lambda, 0)).toBe(true);
                }
            } else {
                const im = Math.sqrt(-disc) / 2;
                expect(contains(centers, radii, trace / 2, im)).toBe(true);
                expect(contains(centers, radii, trace / 2, -im)).toBe(true);
            }
        }
    });

    it("flags strict diagonal dominance as excluding zero", () => {
        const strong = [
            ...mod.run({
                matrix: [
                    [5, 1],
                    [2, 6],
                ],
            }),
        ].at(-1)!;
        expect(strong.meta["excludesZero"]).toBe(true);
        const weak = [
            ...mod.run({
                matrix: [
                    [1, 3],
                    [2, 4],
                ],
            }),
        ].at(-1)!;
        expect(weak.meta["excludesZero"]).toBe(false);
    });

    it("is deterministic", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => f.description);
        const b = [...mod.run(mod.defaultInput)].map((f) => f.description);
        expect(a).toEqual(b);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
