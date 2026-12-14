import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./johnson-circles";

type Pt = [number, number];

interface Case {
    radius: number;
    angles: number[];
}

function centersOf({ radius, angles }: Case): Pt[] {
    return angles.map((degrees) => {
        const radians = (degrees * Math.PI) / 180;
        return [radius * Math.cos(radians), radius * Math.sin(radians)];
    });
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: standard equal-radius circle intersection, then pick the point away from H. */
function otherIntersection(c1: Pt, c2: Pt, r: number): Pt {
    const dx = c2[0] - c1[0];
    const dy = c2[1] - c1[1];
    const d = Math.hypot(dx, dy);
    const mx = (c1[0] + c2[0]) / 2;
    const my = (c1[1] + c2[1]) / 2;
    const h = Math.sqrt(Math.max(0, r * r - (d * d) / 4));
    const nx = -dy / d;
    const ny = dx / d;
    const options: Pt[] = [
        [mx + h * nx, my + h * ny],
        [mx - h * nx, my - h * ny],
    ];
    return options.reduce((best, point) => {
        const bestDistance = Math.hypot(best[0], best[1]);
        const distance = Math.hypot(point[0], point[1]);
        return distance > bestDistance ? point : best;
    });
}

function readPoint(frame: VisualFrame | undefined, id: string): Pt {
    const entity = frame?.entities.find((entry) => entry.id === id);
    return [Number(entity?.metadata["x"] ?? 0), Number(entity?.metadata["y"] ?? 0)];
}

describe("Johnson Circles Theorem", () => {
    it("matches the equal-circle intersection oracle and the congruent fourth circle", () => {
        const cases: Case[] = [
            { radius: 3, angles: [0, 100, 230] },
            { radius: 2, angles: [10, 80, 200] },
            { radius: 4, angles: [30, 150, 280] },
        ];
        for (const testCase of cases) {
            const frames = collect(testCase);
            const last = frames[frames.length - 1];
            const centers = centersOf(testCase);
            const [c0 = [0, 0], c1 = [0, 0], c2 = [0, 0]] = centers;
            const expected: Array<[string, Pt]> = [
                ["x-12", otherIntersection(c1, c2, testCase.radius)],
                ["x-20", otherIntersection(c2, c0, testCase.radius)],
                ["x-01", otherIntersection(c0, c1, testCase.radius)],
            ];
            const s: Pt = [c0[0] + c1[0] + c2[0], c0[1] + c1[1] + c2[1]];
            for (const [id, point] of expected) {
                const actual = readPoint(last, id);
                expect(actual[0]).toBeCloseTo(point[0], 5);
                expect(actual[1]).toBeCloseTo(point[1], 5);
                expect(Math.hypot(actual[0] - s[0], actual[1] - s[1])).toBeCloseTo(
                    testCase.radius,
                    5,
                );
            }
            const readS = readPoint(last, "s");
            expect(readS[0]).toBeCloseTo(s[0], 5);
            expect(readS[1]).toBeCloseTo(s[1], 5);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(0);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeDefined();
            if (frame.codeLineNumber !== undefined) {
                expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
                expect(frame.codeLineNumber).toBeLessThan(lines.length);
                used.add(frame.codeLineNumber);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
