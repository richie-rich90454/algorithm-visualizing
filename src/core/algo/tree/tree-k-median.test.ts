/** Brute-force subset scoring, frame shape, determinism, and termination. */
import { describe, expect, it } from "vitest";
import mod from "./tree-k-median";
import type { VisualFrame } from "@/types";

type Parents = Record<string, string | null>;

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
}

function allDistances(parentMap: Parents, ids: string[]): Map<string, Map<string, number>> {
    const adjacency = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parentMap[id] ?? null;
        if (parent !== null && adjacency.has(parent)) {
            adjacency.get(id)?.push(parent);
            adjacency.get(parent)?.push(id);
        }
    }
    const result = new Map<string, Map<string, number>>();
    for (const source of ids) {
        const row = new Map<string, number>([[source, 0]]);
        const queue = [source];
        while (queue.length > 0) {
            const current = queue.shift() as string;
            for (const neighbor of adjacency.get(current) ?? []) {
                if (!row.has(neighbor)) {
                    row.set(neighbor, (row.get(current) ?? 0) + 1);
                    queue.push(neighbor);
                }
            }
        }
        result.set(source, row);
    }
    return result;
}

function bruteForce(parentMap: Parents, ids: string[], k: number): { cost: number; centers: string[] } {
    const distance = allDistances(parentMap, ids);
    const size = Math.min(Math.max(k, 0), ids.length);
    let bestCost = Number.POSITIVE_INFINITY;
    let bestCenters: string[] = [];
    const total = 1 << ids.length;
    for (let mask = 0; mask < total; mask += 1) {
        let bits = 0;
        for (let i = 0; i < ids.length; i += 1) if ((mask & (1 << i)) !== 0) bits += 1;
        if (bits !== size) continue;
        const centers = ids.filter((_, i) => (mask & (1 << i)) !== 0);
        let cost = 0;
        for (const id of ids) {
            let nearest = Number.POSITIVE_INFINITY;
            for (const center of centers) nearest = Math.min(nearest, distance.get(id)?.get(center) ?? Number.POSITIVE_INFINITY);
            cost += nearest;
        }
        if (cost < bestCost) {
            bestCost = cost;
            bestCenters = centers;
        }
    }
    return { cost: bestCost, centers: bestCenters };
}

const CASES: Array<{ parentMap: Parents; ids: string[]; k: number }> = [
    { parentMap: { A: null, B: "A", C: "B", D: "C", E: "D", F: "E" }, ids: ["A", "B", "C", "D", "E", "F"], k: 1 },
    { parentMap: { A: null, B: "A", C: "A", D: "A", E: "A", F: "A" }, ids: ["A", "B", "C", "D", "E", "F"], k: 2 },
    { parentMap: { A: null, B: "A", C: "A", D: "B", E: "B", F: "C", G: "E", H: "G" }, ids: ["A", "B", "C", "D", "E", "F", "G", "H"], k: 3 },
    { parentMap: { A: null, B: "A", C: "B", D: "C" }, ids: ["A", "B", "C", "D"], k: 4 },
];

describe("Tree k-Median", () => {
    it("matches brute force over all center subsets", () => {
        for (const testCase of CASES) {
            const frames = [...mod.run(testCase)];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta;
            const reference = bruteForce(testCase.parentMap, testCase.ids, testCase.k);
            expect(meta?.["cost"]).toBe(reference.cost);
            expect(meta?.["bestCenters"]).toEqual(reference.centers);
        }
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
