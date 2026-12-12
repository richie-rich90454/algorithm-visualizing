/**
 * truchet-tiling.test.ts – Independent LCG oracle, arc geometry, endpoint
 * continuity, frame shape, termination, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./truchet-tiling";

const SIZE = 4;
const SEED = 987654321;
const TILE = 40;

function collect(input: unknown) {
    return [...mod.run(input)];
}

function orientationsOracle(size: number, seed: number): number[] {
    let state = seed >>> 0;
    const out: number[] = [];
    for (let i = 0; i < size * size; i += 1) {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        out.push(state & 1);
    }
    return out;
}

describe("TruchetTiling", () => {
    it("matches an independent LCG orientation sequence", () => {
        const frames = collect({ size: SIZE, seed: SEED });
        const last = frames[frames.length - 1]!;
        expect(last.meta["orientations"]).toEqual(orientationsOracle(SIZE, SEED));
    });

    it("draws two arcs per tile, each a quarter circle of radius T/2", () => {
        const frames = collect({ size: SIZE, seed: SEED });
        const last = frames[frames.length - 1]!;
        const nodes = last.entities.filter((entity) => entity.metadata["row"] !== undefined);
        expect(nodes.length).toBe(SIZE * SIZE * 2 * 7);
        for (const node of nodes) {
            const [x, y] = node.value as [number, number];
            const cx = Number(node.metadata["centerX"]);
            const cy = Number(node.metadata["centerY"]);
            expect(Math.hypot(x - cx, y - cy)).toBeCloseTo(TILE / 2, 9);
        }
    });

    it("puts every arc endpoint on an edge midpoint shared correctly", () => {
        const frames = collect({ size: SIZE, seed: SEED });
        const last = frames[frames.length - 1]!;
        const counts = new Map<string, number>();
        for (const node of last.entities) {
            if (node.metadata["row"] === undefined) continue;
            const k = Number(node.metadata["k"]);
            if (k !== 0 && k !== 6) continue;
            const [x, y] = node.value as [number, number];
            const key = `${Math.round(x * 2)},${Math.round(y * 2)}`;
            counts.set(key, (counts.get(key) ?? 0) + 1);
        }
        for (const [key, count] of counts) {
            const [x2, y2] = key.split(",").map(Number) as [number, number];
            const x = x2 / 2;
            const y = y2 / 2;
            const onBoundary =
                x <= 0 || x >= SIZE * TILE || y <= 0 || y >= SIZE * TILE;
            expect(count).toBe(onBoundary ? 1 : 2);
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("point");
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates and is deterministic", () => {
        const once = collect(mod.defaultInput);
        const twice = collect(mod.defaultInput);
        expect(once).toEqual(twice);
        expect(once[once.length - 1]?.codeLineNumber).toBe(mod.pseudocode!.length - 1);
    });
});
