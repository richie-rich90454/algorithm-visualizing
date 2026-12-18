/**
 * dominance-drawing.test.ts – Reachability, frame-shape, and determinism checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./dominance-drawing";

type Adjacency = Record<string, string[]>;

function reachability(adjacency: Adjacency, start: string): Set<string> {
    const seen = new Set<string>();
    const stack = [...(adjacency[start] ?? [])];
    while (stack.length > 0) {
        const v = stack.pop() as string;
        if (seen.has(v)) {
            continue;
        }
        seen.add(v);
        for (const w of adjacency[v] ?? []) {
            stack.push(w);
        }
    }
    return seen;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("point");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Dominance Drawing", () => {
    it("places every reachable pair in dominance order", () => {
        const input = mod.defaultInput as { graph: Adjacency };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1] as VisualFrame;
        const coords = new Map<string, { x: number; y: number }>();
        for (const entity of final.entities) {
            coords.set(entity.id.replace("node-", ""), {
                x: Number(entity.metadata["x"]),
                y: Number(entity.metadata["y"]),
            });
        }
        for (const u of Object.keys(input.graph)) {
            const from = coords.get(u);
            expect(from).toBeDefined();
            for (const v of reachability(input.graph, u)) {
                const to = coords.get(v);
                expect(to).toBeDefined();
                expect((from as { x: number }).x).toBeGreaterThanOrEqual((to as { x: number }).x);
                expect((from as { y: number }).y).toBeLessThanOrEqual((to as { y: number }).y);
            }
        }
    });

    it("keeps every direct edge upward", () => {
        const input = mod.defaultInput as { graph: Adjacency };
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1] as VisualFrame;
        const coords = new Map<string, { x: number; y: number }>();
        for (const entity of final.entities) {
            coords.set(entity.id, {
                x: entity.metadata["x"] as number,
                y: entity.metadata["y"] as number,
            });
        }
        for (const edge of final.edges) {
            const source = coords.get(edge.sourceId) as { x: number; y: number };
            const target = coords.get(edge.targetId) as { x: number; y: number };
            expect(source.y).toBeLessThan(target.y);
            expect(source.x).toBeGreaterThan(target.x);
        }
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
