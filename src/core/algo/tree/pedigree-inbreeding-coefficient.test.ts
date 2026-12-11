/**
 * pedigree-inbreeding-coefficient.test.ts - Correctness, frame shape, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./pedigree-inbreeding-coefficient";
import type { VisualFrame } from "@/types";

interface Individual {
    id: string;
    father?: string | null;
    mother?: string | null;
}

interface OracleResult {
    order: string[];
    inbreeding: Record<string, number>;
    kinship: Record<string, Record<string, number>>;
}

/** Path-counting oracle: sum over common ancestors with disjoint paths. */
function oracle(individuals: Individual[]): OracleResult {
    const ids = individuals.map((person) => person.id);
    const idSet = new Set(ids);
    const father = new Map<string, string | null>();
    const mother = new Map<string, string | null>();
    for (const person of individuals) {
        father.set(person.id, person.father && idSet.has(person.father) ? person.father : null);
        mother.set(person.id, person.mother && idSet.has(person.mother) ? person.mother : null);
    }
    const order: string[] = [];
    const seen = new Set<string>();
    const visit = (id: string): void => {
        if (seen.has(id)) {
            return;
        }
        seen.add(id);
        for (const parent of [father.get(id) ?? null, mother.get(id) ?? null]) {
            if (parent) {
                visit(parent);
            }
        }
        order.push(id);
    };
    for (const id of ids) {
        visit(id);
    }

    const pathCache = new Map<string, Map<string, string[][]>>();
    const pathsFrom = (start: string): Map<string, string[][]> => {
        const cached = pathCache.get(start);
        if (cached) {
            return cached;
        }
        const result = new Map<string, string[][]>();
        const walk = (node: string, path: string[]): void => {
            const list = result.get(node) ?? [];
            list.push(path.slice());
            result.set(node, list);
            for (const parent of [father.get(node) ?? null, mother.get(node) ?? null]) {
                if (parent && !path.includes(parent)) {
                    walk(parent, [...path, parent]);
                }
            }
        };
        walk(start, [start]);
        pathCache.set(start, result);
        return result;
    };

    const inbreeding = new Map<string, number>();
    const kinshipValue = (a: string, b: string): number => {
        if (a === b) {
            return 0.5 * (1 + (inbreeding.get(a) ?? 0));
        }
        let total = 0;
        const pathsA = pathsFrom(a);
        const pathsB = pathsFrom(b);
        for (const [ancestor, listA] of pathsA) {
            const listB = pathsB.get(ancestor);
            if (!listB) {
                continue;
            }
            const fA = inbreeding.get(ancestor) ?? 0;
            for (const p1 of listA) {
                for (const p2 of listB) {
                    const set1 = new Set(p1);
                    const common = p2.filter((node) => set1.has(node));
                    if (common.length === 1 && common[0] === ancestor) {
                        total += Math.pow(0.5, p1.length + p2.length - 1) * (1 + fA);
                    }
                }
            }
        }
        return total;
    };

    for (const id of order) {
        const f = father.get(id) ?? null;
        const m = mother.get(id) ?? null;
        inbreeding.set(id, f && m ? kinshipValue(f, m) : 0);
    }

    const kinship: Record<string, Record<string, number>> = {};
    for (const a of ids) {
        kinship[a] = {};
        for (const b of ids) {
            kinship[a][b] = kinshipValue(a, b);
        }
    }
    return { order, inbreeding: Object.fromEntries(inbreeding), kinship };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("Pedigree Inbreeding Coefficient", () => {
    it("computes the inbreeding and kinship of the default pedigree", () => {
        const input = mod.defaultInput as { individuals: Individual[] };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const finalMeta = frames[frames.length - 1]?.meta;
        const expected = oracle(input.individuals);
        const ids = input.individuals.map((person) => person.id);
        expect(finalMeta?.["inbreeding"]).toEqual(ids.map((id) => expected.inbreeding[id]));
        expect(finalMeta?.["kinship"]).toEqual(ids.map((id) => ids.map((other) => expected.kinship[id][other])));
        expect(expected.inbreeding["G"]).toBeCloseTo(0.25, 10);
        expect(expected.kinship["G"]["G"]).toBeCloseTo(0.625, 10);
    });

    it("matches the path oracle on random pedigrees", () => {
        let seed = 97;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        const pick = (bound: number): number => Math.floor((rand() / 0x80000000) * bound);
        for (let t = 0; t < 40; t += 1) {
            const n = 1 + pick(7);
            const individuals: Individual[] = [];
            for (let i = 0; i < n; i += 1) {
                const person: Individual = { id: `p${i}` };
                if (i > 0 && pick(2) === 0) {
                    person.father = `p${pick(i)}`;
                }
                if (i > 0 && pick(2) === 0) {
                    const candidate = `p${pick(i)}`;
                    if (candidate !== person.father) {
                        person.mother = candidate;
                    }
                }
                individuals.push(person);
            }
            const shuffled = individuals
                .map((person) => ({ person, key: rand() }))
                .sort((a, b) => a.key - b.key)
                .map((entry) => entry.person);
            const frames = [...mod.run({ individuals: shuffled })];
            checkFrames(frames);
            const finalMeta = frames[frames.length - 1]?.meta;
            const expected = oracle(shuffled);
            const ids = shuffled.map((person) => person.id);
            const inbreeding = finalMeta?.["inbreeding"] as number[];
            const kinship = finalMeta?.["kinship"] as number[][];
            ids.forEach((id, i) => {
                expect(inbreeding[i]).toBeCloseTo(expected.inbreeding[id] as number, 9);
                ids.forEach((other, j) => {
                    expect(kinship[i][j]).toBeCloseTo(expected.kinship[id][other] as number, 9);
                });
            });
        }
    });

    it("handles an empty pedigree and terminates cleanly", () => {
        const empty = [...mod.run({ individuals: [] })];
        checkFrames(empty);
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
