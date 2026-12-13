/**
 * egalitarian-stable-marriage.test.ts - Independent enumeration oracle.
 *
 * The oracle uses Heap-style swapping with its own stability and cost code,
 * then compares the module's per-candidate verdicts and final optimum.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./egalitarian-stable-marriage";

interface Participant {
    name: string;
    prefs: string[];
}

const input = mod.defaultInput as { men: Participant[]; women: Participant[] };

function drain(data: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(data)];
}

function rankOf(prefs: string[], name: string): number {
    const index = prefs.indexOf(name);
    return index < 0 ? prefs.length : index;
}

interface Verdict {
    stable: boolean;
    cost: number;
}

function oracle(): { verdicts: Map<string, Verdict>; bestCost: number; bestMatching: string } {
    const n = Math.min(input.men.length, input.women.length);
    const perm = Array.from({ length: n }, (_, index) => index);
    const verdicts = new Map<string, Verdict>();
    let bestCost = Number.POSITIVE_INFINITY;
    let bestMatching = "";
    let bestPerm: number[] = [];

    const label = (p: number[]): string =>
        p.map((woman, man) => `${input.men[man]?.name}-${input.women[woman]?.name}`).join(",");

    const evaluate = (p: number[]): void => {
        const wifeOf = new Map<number, number>();
        const husbandOf = new Map<number, number>();
        p.forEach((woman, man) => {
            wifeOf.set(man, woman);
            husbandOf.set(woman, man);
        });
        let stable = true;
        for (let man = 0; man < n && stable; man += 1) {
            const wife = wifeOf.get(man) ?? 0;
            for (let woman = 0; woman < n && stable; woman += 1) {
                if (woman === wife) continue;
                const manPrefers =
                    rankOf(input.men[man]?.prefs ?? [], input.women[woman]?.name ?? "") <
                    rankOf(input.men[man]?.prefs ?? [], input.women[wife]?.name ?? "");
                const womanPrefers =
                    rankOf(input.women[woman]?.prefs ?? [], input.men[man]?.name ?? "") <
                    rankOf(input.women[woman]?.prefs ?? [], input.men[husbandOf.get(woman) ?? 0]?.name ?? "");
                if (manPrefers && womanPrefers) stable = false;
            }
        }
        let cost = 0;
        p.forEach((woman, man) => {
            cost += rankOf(input.men[man]?.prefs ?? [], input.women[woman]?.name ?? "");
            cost += rankOf(input.women[woman]?.prefs ?? [], input.men[man]?.name ?? "");
        });
        verdicts.set(label(p), { stable, cost });
        if (!stable) return;
        let better = cost < bestCost;
        if (cost === bestCost) {
            for (let i = 0; i < n; i += 1) {
                const a = p[i] ?? 0;
                const b = bestPerm[i] ?? 0;
                if (a !== b) {
                    better = a < b;
                    break;
                }
            }
        }
        if (better) {
            bestCost = cost;
            bestMatching = label(p);
            bestPerm = [...p];
        }
    };

    const generate = (k: number): void => {
        if (k === n) {
            evaluate([...perm]);
            return;
        }
        for (let i = k; i < n; i += 1) {
            const tmp = perm[k] ?? 0;
            perm[k] = perm[i] ?? 0;
            perm[i] = tmp;
            generate(k + 1);
            perm[i] = perm[k] ?? 0;
            perm[k] = tmp;
        }
    };
    generate(0);
    return { verdicts, bestCost, bestMatching };
}

describe("EgalitarianStableMarriage", () => {
    it("matches the independent enumeration oracle", () => {
        const expected = oracle();
        const frames = drain();
        const final = frames.at(-1) as VisualFrame;
        expect(Number(final.meta.bestCost)).toBe(expected.bestCost);
        expect(final.meta.bestMatching).toBe(expected.bestMatching);
    });

    it("agrees with the oracle on stability and cost for every candidate", () => {
        const expected = oracle().verdicts;
        const seen = new Map<string, { stable?: boolean; cost?: number }>();
        for (const frame of drain()) {
            const matching = String(frame.meta.matching ?? "");
            if (!matching) continue;
            const entry = seen.get(matching) ?? {};
            if (frame.meta.stable !== undefined) entry.stable = Boolean(frame.meta.stable);
            if (frame.meta.cost !== undefined) entry.cost = Number(frame.meta.cost);
            seen.set(matching, entry);
        }
        expect(seen.size).toBe(expected.size);
        for (const [matching, entry] of seen) {
            const reference = expected.get(matching);
            expect(reference).toBeDefined();
            expect(entry.stable).toBe(reference?.stable);
            if (reference?.stable) expect(entry.cost).toBe(reference?.cost);
        }
    });

    it("emits well-formed frames", () => {
        drain().forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.meta).toBeDefined();
            const ids = frame.entities.map((entity) => entity.id);
            expect(new Set(ids).size).toBe(ids.length);
            const idSet = new Set(ids);
            for (const edge of frame.edges) {
                expect(idSet.has(edge.sourceId)).toBe(true);
                expect(idSet.has(edge.targetId)).toBe(true);
            }
        });
    });

    it("references every pseudocode line", () => {
        const used = new Set(drain().map((frame) => frame.codeLineNumber));
        mod.pseudocode?.forEach((_, index) => {
            expect(used.has(index)).toBe(true);
        });
    });

    it("terminates and is deterministic", () => {
        expect(drain().length).toBeLessThan(1000);
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
