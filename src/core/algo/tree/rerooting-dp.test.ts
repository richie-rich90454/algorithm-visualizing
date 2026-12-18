/**
 * rerooting-dp.test.ts – Minimum viable test for Rerooting DP.
 */

import { describe, expect, it } from "vitest";
import rerootingDp from "./rerooting-dp";

interface TreeInput {
    parentMap: Record<string, string | null>;
    ids: string[];
}

/** Independent oracle: BFS distance sum from every root. */
function referenceSums(input: TreeInput): Map<string, number> {
    const adjacency = new Map<string, string[]>(input.ids.map((id) => [id, []]));
    for (const id of input.ids) {
        const parent = input.parentMap[id] ?? null;
        if (parent !== null && adjacency.has(parent)) {
            adjacency.get(id)!.push(parent);
            adjacency.get(parent)!.push(id);
        }
    }
    const sums = new Map<string, number>();
    for (const source of input.ids) {
        const dist = new Map<string, number>([[source, 0]]);
        const queue = [source];
        for (let i = 0; i < queue.length; i += 1) {
            const u = queue[i]!;
            for (const v of adjacency.get(u) ?? []) {
                if (!dist.has(v)) {
                    dist.set(v, (dist.get(u) ?? 0) + 1);
                    queue.push(v);
                }
            }
        }
        sums.set(
            source,
            [...dist.values()].reduce((a, b) => a + b, 0),
        );
    }
    return sums;
}

describe("RerootingDp", () => {
    it("yields at least one frame", () => {
        const generator = rerootingDp.run(rerootingDp.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });

    it("matches an independent BFS distance sum for every root", () => {
        const input = rerootingDp.defaultInput as TreeInput;
        const final = [...rerootingDp.run(input)].at(-1)!;
        const actual = new Map(
            (final.meta["sums"] as string[]).map((entry) => {
                const [id, value] = entry.split(":");
                return [id!, Number(value)] as const;
            }),
        );
        for (const [id, value] of referenceSums(input)) {
            expect(actual.get(id)).toBe(value);
        }
    });

    it("finishes and the generator terminates cleanly", () => {
        const generator = rerootingDp.run(rerootingDp.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
});
