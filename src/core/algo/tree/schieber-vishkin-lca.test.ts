/**
 * schieber-vishkin-lca.test.ts - Brute-force ancestor check, frame shape,
 * determinism, and termination for the Schieber-Vishkin LCA.
 */

import { describe, expect, it } from "vitest";
import mod from "./schieber-vishkin-lca";

interface LcaInput {
    parentMap: Record<string, string | null>;
    ids: string[];
    queries: Array<[string, string]>;
}

/** Independent brute force: lift both nodes to one depth, then walk together. */
function bruteLca(input: LcaInput, u: string, v: string): string {
    const adjacency = new Map<string, string[]>();
    for (const id of input.ids) {
        adjacency.set(id, []);
    }
    for (const [child, parent] of Object.entries(input.parentMap)) {
        if (parent && adjacency.has(child) && adjacency.has(parent)) {
            adjacency.get(child)?.push(parent);
            adjacency.get(parent)?.push(child);
        }
    }
    const root = input.ids.find((id) => !input.parentMap[id]) ?? input.ids[0];
    const depth = new Map<string, number>([[root, 0]]);
    const up = new Map<string, string | null>([[root, null]]);
    const queue = [root];
    while (queue.length > 0) {
        const current = queue.shift() as string;
        for (const neighbor of adjacency.get(current) ?? []) {
            if (!depth.has(neighbor)) {
                depth.set(neighbor, (depth.get(current) ?? 0) + 1);
                up.set(neighbor, current);
                queue.push(neighbor);
            }
        }
    }
    let a = u;
    let b = v;
    while ((depth.get(a) ?? 0) > (depth.get(b) ?? 0)) {
        a = up.get(a) ?? a;
    }
    while ((depth.get(b) ?? 0) > (depth.get(a) ?? 0)) {
        b = up.get(b) ?? b;
    }
    while (a !== b) {
        a = up.get(a) ?? a;
        b = up.get(b) ?? b;
    }
    return a;
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

function randomInput(n: number, random: () => number): LcaInput {
    const ids = Array.from({ length: n }, (_, i) => `V${i}`);
    const parentMap: Record<string, string | null> = {};
    for (let i = 1; i < n; i += 1) {
        parentMap[ids[i] as string] = ids[Math.floor(random() * i)] as string;
    }
    const queries: Array<[string, string]> = [];
    for (let i = 0; i < 6; i += 1) {
        queries.push([
            ids[Math.floor(random() * n)] as string,
            ids[Math.floor(random() * n)] as string,
        ]);
    }
    return { parentMap, ids, queries };
}

describe("Schieber-Vishkin LCA", () => {
    it("matches brute force on the default queries", () => {
        const input = mod.defaultInput as LcaInput;
        const frames = [...mod.run(input)];
        const answers = frames[frames.length - 1]?.meta["answers"] as string[];
        expect(answers).toHaveLength(input.queries.length);
        input.queries.forEach(([u, v], index) => {
            expect(answers[index]).toBe(`${u},${v}=${bruteLca(input, u, v)}`);
        });
    });

    it("agrees with brute force on random trees", () => {
        const random = seeded(24680);
        for (let trial = 0; trial < 60; trial += 1) {
            const input = randomInput(1 + Math.floor(random() * 12), random);
            const frames = [...mod.run(input)];
            const answers = frames[frames.length - 1]?.meta["answers"] as string[];
            input.queries.forEach(([u, v], index) => {
                expect(answers[index], `trial ${trial} query ${index}`).toBe(
                    `${u},${v}=${bruteLca(input, u, v)}`,
                );
            });
        }
    });

    it("handles a single node and an empty tree", () => {
        const single = [...mod.run({ parentMap: {}, ids: ["A"], queries: [["A", "A"]] })];
        expect((single[single.length - 1]?.meta["answers"] as string[])[0]).toBe("A,A=A");
        const empty = [...mod.run({ parentMap: {}, ids: [], queries: [] })];
        expect(empty.length).toBeGreaterThan(0);
        expect(empty[0]?.entities).toEqual([]);
    });

    it("every frame is well formed and every pseudocode line is used", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const usedLines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(typeof frame.description).toBe("string");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(Number.isInteger(frame.codeLineNumber)).toBe(true);
            expect(frame.codeLineNumber as number).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber as number).toBeLessThan(mod.pseudocode?.length ?? 0);
            usedLines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const entity of frame.entities) {
                expect(typeof entity.metadata["parentId"]).toBe("string");
                expect(Number.isFinite(entity.x)).toBe(true);
                expect(Number.isFinite(entity.y)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...usedLines].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(1);
        expect(generator.next().done).toBe(true);
    });

    it("terminates on a cyclic parent map", () => {
        const frames = [
            ...mod.run({ parentMap: { A: "B", B: "A" }, ids: ["A", "B"], queries: [["A", "B"]] }),
        ];
        const answers = frames[frames.length - 1]?.meta["answers"] as string[];
        expect(answers).toHaveLength(1);
        expect(typeof answers[0]).toBe("string");
    });
});
