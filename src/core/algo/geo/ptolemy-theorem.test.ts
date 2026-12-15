/**
 * ptolemy-theorem.test.ts - Independent chord-length oracle plus frame shape,
 * line coverage, termination, and determinism.
 */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./ptolemy-theorem";

/** Chord length of two points at the given angles on a circle of radius r. */
function chord(radius: number, first: number, second: number): number {
    const difference = (Math.abs(first - second) * Math.PI) / 180;
    return 2 * radius * Math.sin(difference / 2);
}

function frames(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Ptolemy's Theorem", () => {
    it("satisfies the identity for many cyclic quadrilaterals", () => {
        const cases: Array<{ radius: number; angles: number[] }> = [
            { radius: 5, angles: [20, 110, 200, 300] },
            { radius: 3, angles: [0, 90, 180, 270] },
            { radius: 7, angles: [10, 40, 200, 350] },
            { radius: 2, angles: [15, 160, 175, 340] },
            { radius: 4.5, angles: [-30, 30, 150, 210] },
        ];
        for (const { radius, angles } of cases) {
            const sorted = angles
                .map((angle) => ((angle % 360) + 360) % 360)
                .sort((a, b) => a - b);
            const [a, b, c, d] = sorted as [number, number, number, number];
            const ab = chord(radius, a, b);
            const bc = chord(radius, b, c);
            const cd = chord(radius, c, d);
            const da = chord(radius, d, a);
            const ac = chord(radius, a, c);
            const bd = chord(radius, b, d);

            const fs = frames({ radius, angles });
            const last = fs[fs.length - 1];
            expect(Number(last?.meta["ab"])).toBeCloseTo(ab, 9);
            expect(Number(last?.meta["bc"])).toBeCloseTo(bc, 9);
            expect(Number(last?.meta["cd"])).toBeCloseTo(cd, 9);
            expect(Number(last?.meta["da"])).toBeCloseTo(da, 9);
            expect(Number(last?.meta["ac"])).toBeCloseTo(ac, 9);
            expect(Number(last?.meta["bd"])).toBeCloseTo(bd, 9);
            expect(Number(last?.meta["left"])).toBeCloseTo(ac * bd, 9);
            expect(Number(last?.meta["right"])).toBeCloseTo(ab * cd + bc * da, 9);
            expect(Number(last?.meta["error"])).toBeLessThan(1e-9);
        }
    });

    it("balances a square: two diagonals equal four half-diagonals", () => {
        const fs = frames({ radius: 2, angles: [45, 135, 225, 315] });
        const last = fs[fs.length - 1];
        expect(Number(last?.meta["left"])).toBeCloseTo(16, 9);
        expect(Number(last?.meta["right"])).toBeCloseTo(16, 9);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const fs = frames(mod.defaultInput);
        const pc = mod.pseudocode ?? [];
        expect(pc.length).toBeGreaterThanOrEqual(5);
        expect(pc.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        fs.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pc.length);
            used.add(frame.codeLineNumber as number);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.meta).toBeDefined();
        });
        expect(used.size).toBe(pc.length);
    });

    it("terminates and is deterministic", () => {
        const first = frames(mod.defaultInput);
        const second = frames(mod.defaultInput);
        expect(first.length).toBeGreaterThan(2);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
