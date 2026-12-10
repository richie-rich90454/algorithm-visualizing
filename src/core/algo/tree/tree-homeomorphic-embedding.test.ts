/**
 * tree-homeomorphic-embedding.test.ts - Exhaustive injection oracle, frame
 * shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./tree-homeomorphic-embedding";

interface TreeSpec {
    ids: string[];
    parentMap: Record<string, string | null>;
    labels: Record<string, string>;
}

function isAncestor(parentMap: Record<string, string | null>, ancestor: string, node: string): boolean {
    let cursor = parentMap[node] ?? null;
    while (cursor) {
        if (cursor === ancestor) return true;
        cursor = parentMap[cursor] ?? null;
    }
    return false;
}

/** Enumerate injections with roots aligned and check the order-embedding iff. */
function bruteEmbed(pattern: TreeSpec, target: TreeSpec): boolean {
    if (pattern.ids.length > target.ids.length) return false;
    const rootP = pattern.ids[0] as string;
    const rootT = target.ids[0] as string;
    if ((pattern.labels[rootP] ?? "?") !== (target.labels[rootT] ?? "?")) return false;

    const rest = pattern.ids.slice(1);
    const map = new Map<string, string>([[rootP, rootT]]);
    const used = new Set<string>([rootT]);

    const consistent = (): boolean => {
        for (const u of pattern.ids) {
            for (const v of pattern.ids) {
                if (u === v) continue;
                const inPattern = isAncestor(pattern.parentMap, u, v);
                const inTarget = isAncestor(target.parentMap, map.get(u) as string, map.get(v) as string);
                if (inPattern !== inTarget) return false;
            }
        }
        return true;
    };

    const assign = (index: number): boolean => {
        if (index === rest.length) return consistent();
        const node = rest[index] as string;
        for (const candidate of target.ids) {
            if (used.has(candidate)) continue;
            if ((pattern.labels[node] ?? "?") !== (target.labels[candidate] ?? "?")) continue;
            used.add(candidate);
            map.set(node, candidate);
            if (assign(index + 1)) return true;
            used.delete(candidate);
            map.delete(node);
        }
        return false;
    };

    return assign(0);
}

function checkFrames(frames: VisualFrame[], allLines = false): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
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
    if (allLines) {
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    }
}

const defaultInput = mod.defaultInput as { pattern: TreeSpec; target: TreeSpec };

describe("Homeomorphic Tree Embedding", () => {
    it("embeds the default pattern and matches the injection oracle", () => {
        const frames = [...mod.run(defaultInput)];
        checkFrames(frames, true);
        expect(frames[frames.length - 1]?.meta["embeds"]).toBe(true);
        expect(bruteEmbed(defaultInput.pattern, defaultInput.target)).toBe(true);
    });

    it("is reflexive and detects a root label mismatch", () => {
        const same = [...mod.run({ pattern: defaultInput.target, target: defaultInput.target })];
        expect(same[same.length - 1]?.meta["embeds"]).toBe(true);

        const mismatch = [...mod.run({ pattern: defaultInput.pattern, target: { ...defaultInput.target, labels: { ...defaultInput.target.labels, t0: "z" } } })];
        expect(mismatch[mismatch.length - 1]?.meta["embeds"]).toBe(false);
    });

    it("matches the exhaustive oracle on generated random trees", () => {
        let seed = 131;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed / 0x7fffffff;
        };
        const makeTree = (n: number, side: string): TreeSpec => {
            const ids = Array.from({ length: n }, (_, i) => `${side}${i}`);
            const parentMap: Record<string, string | null> = { [`${side}0`]: null };
            const labels: Record<string, string> = {};
            for (let i = 0; i < n; i += 1) {
                if (i > 0) parentMap[`${side}${i}`] = `${side}${Math.floor(rand() * i)}`;
                labels[`${side}${i}`] = ["a", "b", "c"][Math.floor(rand() * 3)] as string;
            }
            return { ids, parentMap, labels };
        };
        for (let trial = 0; trial < 40; trial += 1) {
            const pattern = makeTree(1 + Math.floor(rand() * 5), "p");
            const target = makeTree(1 + Math.floor(rand() * 7), "t");
            const frames = [...mod.run({ pattern, target })];
            checkFrames(frames);
            expect(frames[frames.length - 1]?.meta["embeds"]).toBe(bruteEmbed(pattern, target));
        }
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(defaultInput)]);
        const second = JSON.stringify([...mod.run(defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
