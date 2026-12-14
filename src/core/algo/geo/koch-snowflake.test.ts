import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./koch-snowflake";

interface Case {
    side: number;
    rounds: number;
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function polygonArea(frame: VisualFrame): number {
    const points = frame.entities.map((entity) => [
        Number(entity.metadata["x"] ?? 0),
        Number(entity.metadata["y"] ?? 0),
    ]);
    let sum = 0;
    for (let index = 0; index < points.length - 1; index += 1) {
        const [x1 = 0, y1 = 0] = points[index] ?? [0, 0];
        const [x2 = 0, y2 = 0] = points[index + 1] ?? [0, 0];
        sum += x1 * y2 - x2 * y1;
    }
    return Math.abs(sum) / 2;
}

describe("Koch Snowflake", () => {
    it("matches the edge-count and perimeter recurrence", () => {
        const cases: Case[] = [
            { side: 4, rounds: 3 },
            { side: 2, rounds: 4 },
        ];
        for (const testCase of cases) {
            const frames = collect(testCase);
            for (const frame of frames) {
                const round = frame.meta["round"];
                if (typeof round !== "number" || typeof frame.meta["perimeter"] !== "number") continue;
                const count = frame.entities.length - 1;
                expect(count).toBe(3 * 4 ** round);
                const points = frame.entities.map((entity) => [
                    Number(entity.metadata["x"] ?? 0),
                    Number(entity.metadata["y"] ?? 0),
                ]);
                const first = points[0] ?? [0, 0];
                const last = points[points.length - 1] ?? [0, 0];
                expect(first[0]).toBeCloseTo(last[0], 6);
                expect(first[1]).toBeCloseTo(last[1], 6);
                let total = 0;
                for (let index = 0; index < points.length - 1; index += 1) {
                    const [x1 = 0, y1 = 0] = points[index] ?? [0, 0];
                    const [x2 = 0, y2 = 0] = points[index + 1] ?? [0, 0];
                    const length = Math.hypot(x2 - x1, y2 - y1);
                    expect(length).toBeCloseTo(testCase.side / 3 ** round, 4);
                    total += length;
                }
                expect(total).toBeCloseTo(3 * testCase.side * (4 / 3) ** round, 4);
            }
            const initialArea = polygonArea(frames[0] as VisualFrame);
            const finalArea = polygonArea(frames[frames.length - 1] as VisualFrame);
            expect(finalArea).toBeGreaterThan(initialArea);
            expect(finalArea).toBeLessThan(2 * initialArea);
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
