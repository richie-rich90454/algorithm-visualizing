/**
 * wavelet-packet-best-basis.test.ts – Companion test with explicit pruning enumeration.
 */

import { describe, expect, it } from "vitest";
import mod from "./wavelet-packet-best-basis";

interface NodeMeta {
    key: string;
    parent: string | null;
    cost: number;
}

function finalFrame(input: unknown) {
    let last;
    for (const frame of mod.run(input)) {
        last = frame;
    }
    if (!last) throw new Error("no frames");
    return last;
}

/** Every valid pruning (antichain covering the root), enumerated explicitly. */
function allCuts(key: string, children: Map<string, string[]>): string[][] {
    const kids = children.get(key) ?? [];
    if (kids.length === 0) return [[key]];
    const left = allCuts(kids[0] as string, children);
    const right = allCuts(kids[1] as string, children);
    const combined: string[][] = [[key]];
    for (const a of left) {
        for (const b of right) {
            combined.push([...a, ...b]);
        }
    }
    return combined;
}

describe("WaveletPacketBestBasis", () => {
    it("yields well-formed frames", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
        expect(first.value?.layout).toBe("tree");
        for (const frame of mod.run(mod.defaultInput)) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(7);
        }
    });

    it("matches an explicit enumeration of every pruning", () => {
        const last = finalFrame(mod.defaultInput);
        const nodes = last.meta["nodes"] as unknown as NodeMeta[];
        const cost = new Map(nodes.map((n) => [n.key, n.cost]));
        const children = new Map<string, string[]>();
        for (const node of nodes) {
            if (node.parent) {
                const list = children.get(node.parent) ?? [];
                list.push(node.key);
                children.set(node.parent, list);
            }
        }
        const root = nodes.find((n) => n.parent === null)?.key as string;
        let best = Infinity;
        for (const cut of allCuts(root, children)) {
            const total = cut.reduce((sum, key) => sum + (cost.get(key) ?? 0), 0);
            best = Math.min(best, total);
        }
        expect(Number(last.meta["bestCost"])).toBeCloseTo(best, 5);

        const selected = last.meta["selected"] as string[];
        expect(new Set(selected).size).toBe(selected.length);
        const selectedCost = selected.reduce((sum, key) => sum + (cost.get(key) ?? 0), 0);
        expect(selectedCost).toBeCloseTo(best, 5);
        for (const key of selected) {
            let cursor: string | null = nodes.find((n) => n.key === key)?.parent ?? null;
            while (cursor) {
                expect(selected).not.toContain(cursor);
                cursor = nodes.find((n) => n.key === cursor)?.parent ?? null;
            }
        }
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)].map((f) => f.description);
        const b = [...mod.run(mod.defaultInput)].map((f) => f.description);
        expect(a).toEqual(b);
        expect(a.length).toBeGreaterThan(0);
    });
});
