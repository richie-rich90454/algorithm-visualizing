/**
 * laminar-matroid-basis.test.ts - Exhaustive capacity oracle, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./laminar-matroid-basis";

interface SetNode {
    id: string;
    parent: string | null;
    capacity: number;
}

interface Element {
    id: string;
    weight: number;
    leaf: string;
}

function chain(leaf: string, sets: SetNode[]): string[] {
    const byId = new Map(sets.map((set) => [set.id, set]));
    const out: string[] = [];
    const seen = new Set<string>();
    let cursor: string | null = byId.has(leaf) ? leaf : null;
    while (cursor && !seen.has(cursor)) {
        seen.add(cursor);
        out.push(cursor);
        cursor = byId.get(cursor)?.parent ?? null;
    }
    return out;
}

function feasible(subset: number[], elements: Element[], sets: SetNode[]): boolean {
    const used = new Map<string, number>();
    for (const index of subset) {
        const element = elements[index];
        if (!element) {
            continue;
        }
        for (const id of chain(element.leaf, sets)) {
            used.set(id, (used.get(id) ?? 0) + 1);
        }
    }
    return sets.every((set) => (used.get(set.id) ?? 0) <= set.capacity);
}

function oracle(elements: Element[], sets: SetNode[]): { rank: number; weight: number } {
    let rank = 0;
    let weight = Infinity;
    for (let mask = 0; mask < 1 << elements.length; mask += 1) {
        const subset = elements.map((_, i) => i).filter((i) => (mask & (1 << i)) !== 0);
        if (!feasible(subset, elements, sets)) {
            continue;
        }
        const total = subset.reduce((sum, i) => sum + (elements[i]?.weight ?? 0), 0);
        if (subset.length > rank || (subset.length === rank && total < weight)) {
            rank = subset.length;
            weight = total;
        }
    }
    return { rank, weight };
}

describe("Laminar Matroid Basis", () => {
    it("matches the exhaustive oracle on the default input", () => {
        const input = mod.defaultInput as { sets: SetNode[]; elements: Element[] };
        const expected = oracle(input.elements, input.sets);
        const frames = [...mod.run(input)];
        const last = frames[frames.length - 1];
        expect(last?.meta["accepted"]).toBe(expected.rank);
        expect(last?.meta["totalWeight"]).toBe(expected.weight);
    });

    it("matches the oracle on random laminar instances", () => {
        let seed = 12345;
        const random = (): number => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 0x100000000;
        };
        for (let trial = 0; trial < 20; trial += 1) {
            const sets: SetNode[] = [{ id: "R", parent: null, capacity: 1 + Math.floor(random() * 3) }];
            for (let i = 1; i < 4; i += 1) {
                sets.push({
                    id: `S${i}`,
                    parent: sets[Math.floor(random() * sets.length)]?.id ?? "R",
                    capacity: 1 + Math.floor(random() * 3),
                });
            }
            const elements: Element[] = Array.from({ length: 5 }, (_, i) => ({
                id: `e${i}`,
                weight: 1 + Math.floor(random() * 9),
                leaf: sets[Math.floor(random() * sets.length)]?.id ?? "R",
            }));
            const expected = oracle(elements, sets);
            const frames = [...mod.run({ sets, elements })];
            const last = frames[frames.length - 1];
            expect(last?.meta["accepted"], `trial ${trial}`).toBe(expected.rank);
            expect(last?.meta["totalWeight"], `trial ${trial}`).toBe(expected.weight);
        }
    });

    it("emits well-formed frames and uses every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
