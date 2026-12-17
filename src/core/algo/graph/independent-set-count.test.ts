import { describe, expect, it } from "vitest";
import mod from "./independent-set-count";
import type { VisualFrame } from "@/types";

interface FrameMeta {
    count?: number;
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

function bruteForceCount(edges: Array<[string, string]>): number {
    const labels = [...new Set(edges.flatMap(([a, b]) => [a, b]))].sort();
    const index = new Map(labels.map((label, i) => [label, i]));
    const pairs = edges.map(([a, b]) => [index.get(a)!, index.get(b)!] as [number, number]);
    let total = 0;
    for (let mask = 0; mask < 1 << labels.length; mask += 1) {
        let independent = true;
        for (const [a, b] of pairs) {
            if ((mask & (1 << a)) !== 0 && (mask & (1 << b)) !== 0) {
                independent = false;
                break;
            }
        }
        if (independent) total += 1;
    }
    return total;
}

describe("Counting Independent Sets", () => {
    it("matches a brute-force enumeration", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        expect(meta.count).toBe(bruteForceCount(input.edges));
    });

    it("gives five on the path A-B-C", () => {
        const frames = [
            ...mod.run({
                edges: [
                    ["A", "B"],
                    ["B", "C"],
                ],
            }),
        ];
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        expect(meta.count).toBe(5);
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
