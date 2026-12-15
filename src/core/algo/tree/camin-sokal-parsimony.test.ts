/**
 * camin-sokal-parsimony.test.ts - Brute-force assignment oracle, frame shape,
 * pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./camin-sokal-parsimony";

interface Input {
    parentMap: Record<string, string | null>;
    ids: string[];
    states: Record<string, Record<string, number>>;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: enumerate every assignment of internal states. */
function oracle(input: Input): number {
    const children = new Map<string, string[]>(input.ids.map((id) => [id, []]));
    for (const id of input.ids) {
        const parent = input.parentMap[id] ?? null;
        if (parent !== null) children.get(parent)?.push(id);
    }
    const root = input.ids.find((id) => (input.parentMap[id] ?? null) === null) as string;
    const characters = [...new Set(Object.values(input.states).flatMap((s) => Object.keys(s)))];
    const internal = input.ids.filter((id) => (children.get(id) ?? []).length > 0);
    let total = 0;
    for (const character of characters) {
        let best = Infinity;
        const assignments = 1 << internal.length;
        for (let mask = 0; mask < assignments; mask += 1) {
            const state = new Map<string, number>();
            internal.forEach((id, index) => state.set(id, (mask >> index) & 1));
            for (const id of input.ids) {
                if ((children.get(id) ?? []).length === 0) {
                    state.set(id, input.states[id]?.[character] ?? 0);
                }
            }
            let cost = 0;
            let valid = true;
            for (const id of input.ids) {
                const parent = input.parentMap[id] ?? null;
                if (parent === null) continue;
                const from = state.get(parent) as number;
                const to = state.get(id) as number;
                if (from === 1 && to === 0) {
                    valid = false;
                    break;
                }
                if (from === 0 && to === 1) cost += 1;
            }
            if (valid && cost < best) best = cost;
        }
        total += best;
    }
    return total;
}

const ALT: Input = {
    parentMap: { B: "A", C: "A", D: "B", E: "B", F: "C" },
    ids: ["A", "B", "C", "D", "E", "F"],
    states: {
        D: { x: 1 },
        E: { x: 1 },
        F: { x: 0 },
    },
};

describe("CaminSokalParsimony", () => {
    it("matches the brute-force assignment oracle", () => {
        const input = mod.defaultInput as Input;
        const last = collect(input).at(-1);
        expect(last?.meta["totalScore"]).toBe(oracle(input));
        expect(last?.meta["totalScore"]).toBe(2);
    });

    it("matches the oracle when all leaves share a state", () => {
        const same: Input = {
            parentMap: { B: "A", C: "A" },
            ids: ["A", "B", "C"],
            states: { B: { z: 1 }, C: { z: 1 } },
        };
        expect(collect(same).at(-1)?.meta["totalScore"]).toBe(oracle(same));
        expect(oracle(same)).toBe(0);
    });

    it("matches the oracle on a deeper tree", () => {
        expect(collect(ALT).at(-1)?.meta["totalScore"]).toBe(oracle(ALT));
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
        expect(first.length).toBeLessThan(200);
        expect(first).toEqual(collect(mod.defaultInput));
    });
});
