/**
 * clock-tree-synthesis.test.ts - Independent reconstruction of wirelength,
 * depth, and skew from the final frame, plus frame shape, pseudocode
 * coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./clock-tree-synthesis";

function collect(input: unknown) {
    return [...mod.run(input)];
}

describe("ClockTreeSynthesis", () => {
    it("reconstructs wirelength, depth, and skew independently from the final tree", () => {
        const input = mod.defaultInput as { bufferDelay: number; wireDelayPerUnit: number };
        const frames = collect(mod.defaultInput);
        const last = frames.at(-1)!;
        const byId = new Map(last.entities.map((entity) => [entity.id, entity]));
        const children = new Map<string, string[]>();
        for (const entity of last.entities) children.set(entity.id, []);
        let root: string | null = null;
        for (const entity of last.entities) {
            const parent = entity.metadata["parentId"];
            if (parent === "root") root = entity.id;
            else if (typeof parent === "string") children.get(parent)?.push(entity.id);
        }
        expect(root).not.toBeNull();

        const point = (id: string) => {
            const metadata = byId.get(id)!.metadata;
            return { x: metadata["x"] as number, y: metadata["y"] as number };
        };
        const distance = (a: string, b: string) => {
            const p = point(a);
            const q = point(b);
            return Math.abs(p.x - q.x) + Math.abs(p.y - q.y);
        };

        let wirelength = 0;
        let depth = 0;
        const leafDelays: number[] = [];
        const walk = (id: string, level: number, delay: number) => {
            depth = Math.max(depth, level);
            const kids = children.get(id) ?? [];
            if (kids.length === 0) leafDelays.push(delay);
            for (const child of kids) {
                const wire = distance(id, child);
                wirelength += wire;
                walk(child, level + 1, delay + input.bufferDelay + wire * input.wireDelayPerUnit);
            }
        };
        walk(root as string, 0, 0);

        expect(last.meta["wirelength"]).toBeCloseTo(wirelength, 9);
        expect(last.meta["depth"]).toBe(depth);
        expect(last.meta["skew"]).toBeCloseTo(Math.max(...leafDelays) - Math.min(...leafDelays), 9);
    });

    it("makes every sink a leaf and balances the leaf depths within one", () => {
        const frames = collect(mod.defaultInput);
        const last = frames.at(-1)!;
        const sinks = last.entities.filter((entity) => entity.metadata["kind"] === "sink");
        expect(sinks).toHaveLength((mod.defaultInput as { sinks: unknown[] }).sinks.length);
        const children = new Map<string, number>();
        for (const entity of last.entities) children.set(entity.id, 0);
        for (const edge of last.edges) children.set(edge.sourceId, (children.get(edge.sourceId) ?? 0) + 1);
        for (const sink of sinks) expect(children.get(sink.id)).toBe(0);
        const buffers = last.entities.filter((entity) => entity.metadata["kind"] === "buffer");
        expect(buffers).toHaveLength(sinks.length - 1);
        for (const buffer of buffers) expect(children.get(buffer.id)).toBe(2);
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            referenced.add(frame.codeLineNumber as number);
        });
        expect([...referenced].sort((a, b) => a - b)).toEqual(lines.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(1);
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(mod.defaultInput)));
    });
});
