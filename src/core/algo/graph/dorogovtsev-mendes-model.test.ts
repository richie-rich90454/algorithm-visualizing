import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./dorogovtsev-mendes-model";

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
            expect(edge.sourceId).not.toBe(edge.targetId);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("Dorogovtsev-Mendes Model", () => {
    it("has the exact vertex and edge counts of a 2-tree", () => {
        const steps = (mod.defaultInput as { steps: number }).steps;
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const last = frames.at(-1)!;
        expect(last.meta["vertices"]).toBe(3 + steps);
        expect(last.meta["edgeCount"]).toBe(3 + 2 * steps);
        expect(last.entities.length).toBe(3 + steps);
        expect(last.edges.length).toBe(3 + 2 * steps);
        const pairs = last.edges.map((edge) =>
            edge.id.replace("edge-", "").split("-").sort().join("-"),
        );
        expect(new Set(pairs).size).toBe(pairs.length);
    });

    it("is a 2-tree: every vertex after the seed has two adjacent earlier neighbors", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const last = frames.at(-1)!;
        const adjacency = new Map<string, Set<string>>();
        for (const edge of last.edges) {
            const a = edge.sourceId.replace("node-", "");
            const b = edge.targetId.replace("node-", "");
            if (!adjacency.has(a)) adjacency.set(a, new Set());
            if (!adjacency.has(b)) adjacency.set(b, new Set());
            adjacency.get(a)!.add(b);
            adjacency.get(b)!.add(a);
        }
        const labels = [...adjacency.keys()].sort(
            (a, b) => a.charCodeAt(0) - b.charCodeAt(0) || a.length - b.length,
        );
        expect(labels.length).toBeGreaterThanOrEqual(4);
        for (let i = 3; i < labels.length; i += 1) {
            const vertex = labels[i] as string;
            const earlier = [...(adjacency.get(vertex) ?? [])].filter(
                (other) => labels.indexOf(other) < i,
            );
            expect(earlier.length).toBe(2);
            expect(adjacency.get(earlier[0]!)!.has(earlier[1]!)).toBe(true);
        }
    });

    it("references every pseudocode line", () => {
        const lines = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode!.length);
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(a.length);
        expect(generator.next().done).toBe(true);
    });
});
