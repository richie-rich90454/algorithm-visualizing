import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./triangle-excircles";

type Pt = [number, number];

const vertices: Pt[] = [
    [0, 0],
    [5, 0],
    [2, 4],
];

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function lineDistance(p: Pt, a: Pt, b: Pt): number {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const norm = Math.hypot(dx, dy);
    if (norm === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
    return Math.abs(dy * (p[0] - a[0]) - dx * (p[1] - a[1])) / norm;
}

/** Independent oracle: area and exradii from side lengths, plus line distances. */
function oracle(triangle: Pt[]): { area: number; radii: number[] } {
    const [A = [0, 0], B = [0, 0], C = [0, 0]] = triangle;
    const a = Math.hypot(B[0] - C[0], B[1] - C[1]);
    const b = Math.hypot(C[0] - A[0], C[1] - A[1]);
    const c = Math.hypot(A[0] - B[0], A[1] - B[1]);
    const s = (a + b + c) / 2;
    const area = Math.abs((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])) / 2;
    return { area, radii: [area / (s - a), area / (s - b), area / (s - c)] };
}

describe("Triangle Excircles", () => {
    it("matches the exradius oracle and is tangent to every side line", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        const expected = oracle(vertices);
        expect(expected.area).toBeGreaterThan(0);
        const sides: Array<[Pt, Pt]> = [
            [vertices[1] ?? [0, 0], vertices[2] ?? [0, 0]],
            [vertices[2] ?? [0, 0], vertices[0] ?? [0, 0]],
            [vertices[0] ?? [0, 0], vertices[1] ?? [0, 0]],
        ];
        for (let index = 0; index < 3; index += 1) {
            const entity = last?.entities.find((entry) => entry.id === `ex-${index}`);
            expect(entity).toBeDefined();
            const cx = Number(entity?.metadata["x"] ?? 0);
            const cy = Number(entity?.metadata["y"] ?? 0);
            const radius = Number(entity?.metadata["radius"] ?? 0);
            expect(radius).toBeCloseTo(expected.radii[index] ?? 0, 5);
            for (const [p, q] of sides) {
                expect(lineDistance([cx, cy], p, q)).toBeCloseTo(radius, 5);
            }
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
