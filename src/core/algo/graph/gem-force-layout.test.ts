/**
 * gem-force-layout.test.ts – Frame, determinism, and energy checks for GEM.
 */

import { describe, expect, it } from "vitest";
import gem from "./gem-force-layout";

type Frames = ReturnType<typeof framesOf>;

function framesOf(input: unknown) {
    return [...gem.run(input)];
}

function checkFrameShape(frames: Frames) {
    const lines = gem.pseudocode?.length ?? 0;
    const referenced = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.layout).toBe(gem.visualType);
        referenced.add(frame.codeLineNumber as number);
        const ids = new Set(frame.entities.map((e) => e.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const entity of frame.entities) {
            expect(entity.type).toBe("node");
            expect(Number.isFinite(entity.x)).toBe(true);
            expect(Number.isFinite(entity.y)).toBe(true);
        }
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
    for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
}

function positionsOf(frames: Frames) {
    const final = frames[frames.length - 1];
    return new Map((final?.entities ?? []).map((e) => [e.id, [e.x, e.y] as [number, number]]));
}

function meanEdgeDeviation(frames: Frames, index: number): number {
    const frame = frames[index];
    const k = Number(frame?.meta.k);
    const pos = new Map((frame?.entities ?? []).map((e) => [e.id, [e.x, e.y] as [number, number]]));
    const deviations = (frame?.edges ?? []).map((edge) => {
        const a = pos.get(edge.sourceId) as [number, number];
        const b = pos.get(edge.targetId) as [number, number];
        return Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1]) - k);
    });
    return deviations.reduce((sum, d) => sum + d, 0) / Math.max(1, deviations.length);
}

describe("GEM Force-Directed Layout", () => {
    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesOf(gem.defaultInput);
        expect(frames.length).toBeGreaterThan(4);
        expect(frames.length).toBeLessThan(200);
        checkFrameShape(frames);
    });

    it("keeps the temperature bounded and finite", () => {
        const frames = framesOf(gem.defaultInput);
        for (const frame of frames) {
            const temperature = Number(frame.meta.temperature);
            const k = Number(frame.meta.k);
            expect(Number.isFinite(temperature)).toBe(true);
            expect(temperature).toBeGreaterThanOrEqual(k * 1e-3 - 1e-9);
            expect(temperature).toBeLessThanOrEqual(k + 1e-9);
        }
    });

    it("is deterministic and spreads vertices to distinct positions", () => {
        const a = positionsOf(framesOf(gem.defaultInput));
        const b = positionsOf(framesOf(gem.defaultInput));
        expect([...a.entries()]).toEqual([...b.entries()]);
        const unique = new Set([...a.values()].map(([x, y]) => `${x.toFixed(6)},${y.toFixed(6)}`));
        expect(unique.size).toBe(a.size);
    });

    it("reduces the average spring-length deviation", () => {
        const frames = framesOf(gem.defaultInput);
        const initial = meanEdgeDeviation(frames, 0);
        const final = meanEdgeDeviation(frames, frames.length - 1);
        expect(final).toBeLessThan(initial);
    });
});
