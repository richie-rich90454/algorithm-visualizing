import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./hyperbolic-triangle-area";

/**
 * Independent oracle: the hyperbolic half-angle formula
 * tan(A/2) = sqrt(sinh(s-b) sinh(s-c) / (sinh(s) sinh(s-a))).
 */
function oracleAngle(a: number, b: number, c: number): number {
    const s = (a + b + c) / 2;
    const tangent = Math.sqrt(
        (Math.sinh(s - b) * Math.sinh(s - c)) / (Math.sinh(s) * Math.sinh(s - a)),
    );
    return 2 * Math.atan(tangent);
}

function collect(sides = [1, 1.2, 1.5]): VisualFrame[] {
    return Array.from(mod.run({ sides }));
}

describe("HyperbolicTriangleArea", () => {
    it("matches the half-angle oracle for every angle and the area", () => {
        const [a = 1, b = 1.2, c = 1.5] = [1, 1.2, 1.5];
        const frames = collect();
        const angles = frames.find((frame) => frame.meta["angleA"] !== undefined);
        expect(angles).toBeDefined();
        expect(angles?.meta["angleA"] as number).toBeCloseTo(oracleAngle(a, b, c), 12);
        expect(angles?.meta["angleB"] as number).toBeCloseTo(oracleAngle(b, c, a), 12);
        expect(angles?.meta["angleC"] as number).toBeCloseTo(oracleAngle(c, a, b), 12);

        const expected =
            Math.PI - (oracleAngle(a, b, c) + oracleAngle(b, c, a) + oracleAngle(c, a, b));
        const last = frames[frames.length - 1];
        expect(last?.meta["area"] as number).toBeCloseTo(expected, 12);
        expect(last?.meta["area"] as number).toBeGreaterThan(0);
    });

    it("approaches the Euclidean area for a tiny triangle", () => {
        const side = 0.01;
        const frames = collect([side, side, side]);
        const last = frames[frames.length - 1];
        const euclidean = (Math.sqrt(3) / 4) * side * side;
        expect(last?.meta["area"] as number).toBeCloseTo(euclidean, 6);
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(lineCount).toBeGreaterThan(0);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe(mod.visualType);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            referenced.add(frame.codeLineNumber ?? -1);
        });
        for (let line = 0; line < lineCount; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates with at least one frame", () => {
        expect(collect().length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });
});
