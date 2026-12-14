import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./gnomonic-projection";

const DEG = Math.PI / 180;
const centerLat = 20;
const centerLon = -10;

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function dot(a: number[], b: number[]): number {
    return (a[0] ?? 0) * (b[0] ?? 0) + (a[1] ?? 0) * (b[1] ?? 0) + (a[2] ?? 0) * (b[2] ?? 0);
}

/** Independent oracle: project the 3D unit vector, not the lat/lon formula. */
function vectorProject(lat: number, lon: number): { x: number; y: number; denom: number } {
    const phi = lat * DEG;
    const lambda = lon * DEG;
    const phi0 = centerLat * DEG;
    const lambda0 = centerLon * DEG;
    const v = [Math.cos(phi) * Math.cos(lambda), Math.cos(phi) * Math.sin(lambda), Math.sin(phi)];
    const c = [Math.cos(phi0) * Math.cos(lambda0), Math.cos(phi0) * Math.sin(lambda0), Math.sin(phi0)];
    const e1 = [-Math.sin(lambda0), Math.cos(lambda0), 0];
    const e2 = [
        -Math.sin(phi0) * Math.cos(lambda0),
        -Math.sin(phi0) * Math.sin(lambda0),
        Math.cos(phi0),
    ];
    const denom = dot(v, c);
    return { x: dot(v, e1) / denom, y: dot(v, e2) / denom, denom };
}

describe("Gnomonic Projection", () => {
    it("matches the vector oracle and maps great circles to lines", () => {
        const frames = collect();
        const last = frames[frames.length - 1];
        expect(last).toBeDefined();
        const projected = (last?.entities ?? []).filter((entity) => /^g-\d+$/.test(entity.id));
        expect(projected.length).toBeGreaterThan(0);
        for (const entity of projected) {
            const lat = Number(entity.metadata["lat"] ?? 0);
            const lon = Number(entity.metadata["lon"] ?? 0);
            const expected = vectorProject(lat, lon);
            expect(expected.denom).toBeGreaterThan(0);
            expect(Number(entity.metadata["x"])).toBeCloseTo(expected.x, 5);
            expect(Number(entity.metadata["y"])).toBeCloseTo(expected.y, 5);
        }
        expect(frames.some((frame) => frame.meta["visible"] === false)).toBe(true);
        for (const circle of [0, 1]) {
            const points = (last?.entities ?? [])
                .filter((entity) => entity.id.startsWith(`gc-${circle}-`))
                .sort(
                    (a, b) =>
                        Number(a.id.split("-")[2] ?? 0) - Number(b.id.split("-")[2] ?? 0),
                )
                .map((entity) => [
                    Number(entity.metadata["x"] ?? 0),
                    Number(entity.metadata["y"] ?? 0),
                ]);
            expect(points.length).toBeGreaterThan(3);
            for (let index = 0; index < points.length - 2; index += 1) {
                const [x1 = 0, y1 = 0] = points[index] ?? [0, 0];
                const [x2 = 0, y2 = 0] = points[index + 1] ?? [0, 0];
                const [x3 = 0, y3 = 0] = points[index + 2] ?? [0, 0];
                const cross = (x2 - x1) * (y3 - y2) - (y2 - y1) * (x3 - x2);
                const scale =
                    Math.hypot(x2 - x1, y2 - y1) * Math.hypot(x3 - x2, y3 - y2) || 1;
                expect(Math.abs(cross) / scale).toBeLessThan(1e-4);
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
