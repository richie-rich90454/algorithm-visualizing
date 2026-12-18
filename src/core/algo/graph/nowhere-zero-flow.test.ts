import { describe, expect, it } from "vitest";
import mod from "./nowhere-zero-flow";
import type { VisualFrame } from "@/types";

interface FrameMeta {
    flow?: number[];
    found?: boolean;
    dimension?: number;
    modulus?: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Nowhere-Zero Z_k Flow", () => {
    it("produces a nonzero, conserved flow", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]>; modulus: number };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        expect(meta.found).toBe(true);
        const k = meta.modulus!;
        const labels = [...new Set(input.edges.flatMap(([a, b]) => [a, b]))].sort();
        const index = new Map(labels.map((label, i) => [label, i]));
        const balance = new Map<string, number>(labels.map((label) => [label, 0]));
        input.edges.forEach(([a, b], e) => {
            const value = meta.flow![e]!;
            expect(value).toBeGreaterThan(0);
            expect(value).toBeLessThan(k);
            const from = index.get(a)! <= index.get(b)! ? a : b;
            const to = from === a ? b : a;
            balance.set(from, (balance.get(from)! - value + k) % k);
            balance.set(to, (balance.get(to)! + value) % k);
        });
        for (const label of labels) expect(balance.get(label)).toBe(0);
    });

    it("has cycle-rank dimension and reports no flow on a tree", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(mod.defaultInput)];
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        const labels = new Set(input.edges.flatMap(([a, b]) => [a, b]));
        expect(meta.dimension).toBe(input.edges.length - labels.size + 1);
        const tree = [
            ...mod.run({
                edges: [
                    ["A", "B"],
                    ["B", "C"],
                    ["C", "D"],
                ],
                modulus: 3,
            }),
        ];
        const treeMeta = tree[tree.length - 1]!.meta as FrameMeta;
        expect(treeMeta.found).toBe(false);
    });

    it("reports a capped scan honestly instead of claiming no flow exists", () => {
        const edges: Array<[string, string]> = [];
        for (let t = 0; t < 13; t += 1) {
            const a = `t${t}a`;
            const b = `t${t}b`;
            const c = `t${t}c`;
            edges.push([a, b], [b, c], [c, a]);
        }
        const frames = [...mod.run({ edges, modulus: 3 })];
        const meta = frames[frames.length - 1]!.meta as FrameMeta & { capped?: boolean };
        expect(meta.found).toBe(false);
        expect(meta.capped).toBe(true);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
