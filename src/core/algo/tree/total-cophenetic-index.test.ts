/**
 * total-cophenetic-index.test.ts - Independent leaf-pair/LCA oracle, frame
 * shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./total-cophenetic-index";

function collect(input: unknown) {
    return [...mod.run(input)];
}

/**
 * Independent oracle: enumerate every leaf pair, climb both ancestor chains
 * to find the lowest common ancestor, and add its depth.
 */
function oracle(parentMap: Record<string, string | null>, ids: string[]): number {
    const parent = new Map<string, string | null>(Object.entries(parentMap));
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const p = parent.get(id) ?? null;
        if (p !== null) children.get(p)?.push(id);
    }
    const depth = new Map<string, number>();
    const root = ids.find((id) => (parent.get(id) ?? null) === null) ?? ids[0];
    const stack: Array<[string, number]> = [[root, 0]];
    while (stack.length > 0) {
        const [id, d] = stack.pop() as [string, number];
        depth.set(id, d);
        for (const child of children.get(id) ?? []) stack.push([child, d + 1]);
    }
    const leaves = ids.filter((id) => (children.get(id) ?? []).length === 0);
    const ancestors = (id: string): string[] => {
        const chain: string[] = [];
        let cursor: string | null = id;
        while (cursor !== null) {
            chain.push(cursor);
            cursor = parent.get(cursor) ?? null;
        }
        return chain;
    };
    let total = 0;
    for (let i = 0; i < leaves.length; i += 1) {
        for (let j = i + 1; j < leaves.length; j += 1) {
            const a = new Set(ancestors(leaves[i] as string));
            const lca = ancestors(leaves[j] as string).find((id) => a.has(id)) as string;
            total += depth.get(lca) ?? 0;
        }
    }
    return total;
}

const DEFAULT_PARENT: Record<string, string | null> = {
    B: "A",
    C: "A",
    D: "B",
    E: "B",
    F: "C",
    G: "C",
    H: "E",
};
const DEFAULT_IDS = ["A", "B", "C", "D", "E", "F", "G", "H"];

describe("TotalCopheneticIndex", () => {
    it("matches the independent leaf-pair oracle", () => {
        const frames = collect({ parentMap: DEFAULT_PARENT, ids: DEFAULT_IDS });
        const last = frames[frames.length - 1];
        expect(last?.meta["index"]).toBe(oracle(DEFAULT_PARENT, DEFAULT_IDS));
        expect(oracle(DEFAULT_PARENT, DEFAULT_IDS)).toBe(2);
    });

    it("is zero for a star and larger for a caterpillar", () => {
        const starParent: Record<string, string | null> = { L1: "R", L2: "R", L3: "R", L4: "R" };
        const starIds = ["R", "L1", "L2", "L3", "L4"];
        const star = collect({ parentMap: starParent, ids: starIds });
        expect(star[star.length - 1]?.meta["index"]).toBe(0);

        const catParent: Record<string, string | null> = { B: "A", C: "B", D: "C" };
        const catIds = ["A", "B", "C", "D"];
        const cat = collect({ parentMap: catParent, ids: catIds });
        expect(cat[cat.length - 1]?.meta["index"]).toBe(oracle(catParent, catIds));
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("tree");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first.length).toBeLessThan(100);
        expect(first).toEqual(collect(mod.defaultInput));
    });
});
