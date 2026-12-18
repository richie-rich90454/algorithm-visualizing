/**
 * koebe-circle-packing.test.ts – Tangency and non-overlap oracle.
 */

import { describe, expect, it } from "vitest";
import mod from "./koebe-circle-packing";

type Frames = ReturnType<typeof framesOf>;

function framesOf(input: unknown) {
    return [...mod.run(input)];
}

function checkFrameShape(frames: Frames) {
    const lines = mod.pseudocode?.length ?? 0;
    const referenced = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.layout).toBe(mod.visualType);
        referenced.add(frame.codeLineNumber as number);
        const ids = new Set(frame.entities.map((e) => e.id));
        expect(ids.size).toBe(frame.entities.length);
        for (const entity of frame.entities) {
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

const parseMap = (text: string) =>
    new Map(
        text
            .split(/[,;]/)
            .filter(Boolean)
            .map((entry) => entry.split(":") as [string, string])
            .map(([label, value]) => [label, Number(value)]),
    );

describe("Koebe Circle Packing", () => {
    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesOf(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(4);
        checkFrameShape(frames);
    });

    it("is deterministic", () => {
        const a = framesOf(mod.defaultInput).at(-1);
        const b = framesOf(mod.defaultInput).at(-1);
        expect(a?.meta.positions).toBe(b?.meta.positions);
        expect(a?.meta.radii).toBe(b?.meta.radii);
    });

    it("keeps the outer triangle at unit radius", () => {
        const final = framesOf(mod.defaultInput).at(-1);
        const radii = parseMap(String(final?.meta.radii));
        expect(radii.get("A")).toBeCloseTo(1, 6);
        expect(radii.get("B")).toBeCloseTo(1, 6);
        expect(radii.get("C")).toBeCloseTo(1, 6);
        for (const value of radii.values()) expect(value).toBeGreaterThan(0);
    });

    it("produces tangent circles on edges and no overlaps off edges", () => {
        const final = framesOf(mod.defaultInput).at(-1);
        const radii = parseMap(String(final?.meta.radii));
        const points = new Map(
            (final?.entities ?? []).map((e) => [e.label, [e.x, e.y] as [number, number]]),
        );
        const labels = [...points.keys()];
        const graph = (mod.defaultInput as { graph: Record<string, string[]> }).graph;
        const edges = new Set<string>();
        for (const [u, neighbors] of Object.entries(graph)) {
            for (const v of neighbors) edges.add([u, v].sort().join("|"));
        }
        const dist = (u: string, v: string) => {
            const a = points.get(u) as [number, number];
            const b = points.get(v) as [number, number];
            return Math.hypot(a[0] - b[0], a[1] - b[1]);
        };
        for (let i = 0; i < labels.length; i += 1) {
            for (let j = i + 1; j < labels.length; j += 1) {
                const u = labels[i] as string;
                const v = labels[j] as string;
                const ru = radii.get(u) as number;
                const rv = radii.get(v) as number;
                const d = dist(u, v);
                if (edges.has([u, v].sort().join("|"))) {
                    expect(Math.abs(d - (ru + rv))).toBeLessThan(0.05);
                } else {
                    expect(d).toBeGreaterThan(ru + rv - 0.05);
                }
            }
        }
    });
});
