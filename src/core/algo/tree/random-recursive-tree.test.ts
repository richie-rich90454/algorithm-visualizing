import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./random-recursive-tree";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const entity of frame.entities) {
            expect(VALID.has(entity.state)).toBe(true);
        }
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(VALID.has(edge.state)).toBe(true);
        }
        // Every frame is a tree on its displayed vertices.
        const parents = new Map<string, string>();
        for (const edge of frame.edges) {
            const parent = edge.sourceId.replace("node-", "");
            const child = edge.targetId.replace("node-", "");
            expect(parents.has(child)).toBe(false);
            parents.set(child, parent);
        }
        expect(frame.edges.length).toBe(frame.entities.length - 1);
        for (const entity of frame.entities) {
            let node = entity.id.replace("node-", "");
            const chain = new Set<string>();
            while (parents.has(node)) {
                expect(chain.has(node)).toBe(false);
                chain.add(node);
                node = parents.get(node)!;
            }
            expect(node).toBe("1");
        }
    });
}

describe("Random Recursive Tree", () => {
    it("obeys parent(i) < i, depth recurrence, and the edge count", () => {
        const input = { n: 14, seed: 9 };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames.at(-1)!;
        expect(final.meta["added"]).toBe(input.n);
        expect(final.meta["n"]).toBe(input.n);
        expect(final.edges.length).toBe(input.n - 1);
    });

    it("matches the exact expected total depth by enumeration", () => {
        const n = 6;
        let count = 0;
        let total = 0;
        const depth = new Array<number>(n + 1).fill(0);
        const assign = (i: number): void => {
            if (i > n) {
                count += 1;
                total += depth.slice(1, n + 1).reduce((sum, value) => sum + value, 0);
                return;
            }
            for (let parent = 1; parent < i; parent += 1) {
                depth[i] = depth[parent]! + 1;
                assign(i + 1);
            }
        };
        assign(2);
        const expected = total / count;
        const final = [...mod.run({ n, seed: 1 })].at(-1)!;
        expect(Number(final.meta["expectedTotalDepth"])).toBeCloseTo(expected, 5);
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode?.length);
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });
});
