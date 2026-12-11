/**
 * icosphere-subdivision.test.ts – Euler characteristic and closed-form vertex,
 * edge, and face counts, sphere radii, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./icosphere-subdivision";

function framesFor(input: unknown) {
    const frames = [];
    const gen = mod.run(input);
    for (let guard = 0; guard < 5000; guard += 1) {
        const result = gen.next();
        if (result.done) break;
        frames.push(result.value);
    }
    expect(frames.length).toBeLessThan(5000);
    return frames;
}

describe("Icosphere Subdivision", () => {
    it("matches the closed-form vertex, edge, and face counts", () => {
        const frames = framesFor({ levels: 3 });
        const byLevel = new Map<number, (typeof frames)[number]>();
        for (const frame of frames) {
            byLevel.set(frame.meta.level as number, frame);
        }
        for (let level = 0; level <= 3; level += 1) {
            const frame = byLevel.get(level)!;
            const vertices = frame.meta.vertices as number;
            const edges = frame.meta.edges as number;
            const faces = frame.meta.faces as number;
            expect(vertices).toBe(10 * 4 ** level + 2);
            expect(edges).toBe(30 * 4 ** level);
            expect(faces).toBe(20 * 4 ** level);
            expect(vertices - edges + faces).toBe(2);
        }
    });

    it("keeps every vertex on the unit sphere", () => {
        for (const frame of framesFor({ levels: 2 })) {
            expect(Math.abs((frame.meta.maxNorm as number) - 1)).toBeLessThan(1e-12);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = framesFor(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(5);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber!);
            expect(frame.layout).toBe("graph");
            const ids = new Set(frame.entities.map((entity) => entity.id));
            const seen = new Set<string>();
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(seen.has(edge.id)).toBe(false);
                seen.add(edge.id);
            }
        });
        expect(referenced.size).toBe(mod.pseudocode!.length);
    });

    it("is deterministic and terminates", () => {
        const first = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        const second = framesFor(mod.defaultInput).map((frame) => JSON.stringify(frame));
        expect(first).toEqual(second);
        expect(first.length).toBeLessThan(100);
    });
});
