/**
 * monge-theorem-homothety.test.ts - Independent ratio and collinearity checks,
 * frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./monge-theorem-homothety";

type Pt = [number, number];

function collect(input: unknown) {
    return [...mod.run(input)];
}

function sub(a: Pt, b: Pt): Pt {
    return [a[0] - b[0], a[1] - b[1]];
}

function cross(a: Pt, b: Pt): number {
    return a[0] * b[1] - a[1] * b[0];
}

function dist(a: Pt, b: Pt): number {
    return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

function point(value: unknown): Pt {
    const pair = value as number[];
    return [Number(pair[0]), Number(pair[1])];
}

describe("MongeTheorem", () => {
    it("places each external center at the radius ratio and on the center line", () => {
        const frames = collect(mod.defaultInput);
        const circles = (mod.defaultInput as { circles: Array<{ x: number; y: number; r: number }> }).circles;
        const centers: Pt[] = circles.map((c) => [c.x, c.y]);
        const radii = circles.map((c) => c.r);

        const external = frames
            .flatMap((frame) => frame.entities)
            .filter((entity) => entity.metadata["kind"] === "external")
            .map((entity) => ({ id: entity.id, p: point(entity.value) }));
        const byId = new Map(external.map((entry) => [entry.id, entry.p]));
        const pairs: Array<[string, number, number]> = [
            ["E01", 0, 1],
            ["E12", 1, 2],
            ["E20", 2, 0],
        ];
        for (const [id, i, j] of pairs) {
            const p = byId.get(id);
            expect(p).toBeDefined();
            if (!p) continue;
            expect(Math.abs(cross(sub(p, centers[i]!), sub(centers[j]!, centers[i]!)))).toBeLessThan(1e-6);
            expect(dist(p, centers[i]!) / dist(p, centers[j]!)).toBeCloseTo(radii[i]! / radii[j]!, 6);
        }
    });

    it("reports collinear external and mixed axes", () => {
        const frames = collect(mod.defaultInput);
        const last = frames[frames.length - 1]!;
        expect(last.meta["answer"]).toBe(true);
        const collinearFrame = frames.find((frame) => frame.codeLineNumber === 4)!;
        expect(collinearFrame.meta["externalOk"]).toBe(true);
        const mixedFrame = frames.find((frame) => frame.codeLineNumber === 6)!;
        expect(mixedFrame.meta["mixedOk"]).toBe(true);
    });

    it("emits well-formed point frames with every code line used", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("point");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((x, y) => x - y)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic across repeated runs", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
