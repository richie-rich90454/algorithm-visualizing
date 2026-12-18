/**
 * sankoff-parsimony.test.ts – Exhaustive parsimony check, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./sankoff-parsimony";

type Parents = Record<string, string | null>;

function changesOf(parents: Parents, states: Record<string, string>): number {
    let changes = 0;
    for (const [child, parent] of Object.entries(parents)) {
        if (parent && states[child] !== states[parent]) {
            changes += 1;
        }
    }
    return changes;
}

/** Try every assignment of the internal nodes and keep the cheapest. */
function bruteScore(parents: Parents, ids: string[], observed: Record<string, string>): number {
    const internal = ids.filter((id) => observed[id] === undefined);
    const alphabet = [...new Set(Object.values(observed))].sort();
    let best = Infinity;
    const assignment: Record<string, string> = { ...observed };
    const walk = (index: number): void => {
        if (index === internal.length) {
            best = Math.min(best, changesOf(parents, assignment));
            return;
        }
        const node = internal[index] as string;
        for (const state of alphabet) {
            assignment[node] = state;
            walk(index + 1);
        }
    };
    walk(0);
    return best;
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
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Sankoff Parsimony", () => {
    it("is optimal on the default tree", () => {
        const input = mod.defaultInput as {
            parentMap: Parents;
            ids: string[];
            states: Record<string, string>;
        };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1] as VisualFrame;
        expect(final.meta["score"]).toBe(bruteScore(input.parentMap, input.ids, input.states));
    });

    it("reports an assignment whose change count equals the score", () => {
        const input = mod.defaultInput as {
            parentMap: Parents;
            ids: string[];
            states: Record<string, string>;
        };
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1] as VisualFrame;
        const assignment = final.meta["assignment"] as Record<string, string>;
        expect(Object.keys(assignment).sort()).toEqual([...input.ids].sort());
        for (const [id, state] of Object.entries(input.states)) {
            expect(assignment[id]).toBe(state);
        }
        expect(changesOf(input.parentMap, assignment)).toBe(final.meta["score"]);
    });

    it("matches brute force on random small trees", () => {
        let seed = 5;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed / 0x7fffffff;
        };
        for (let trial = 0; trial < 30; trial += 1) {
            const n = 2 + (trial % 7);
            const ids = Array.from({ length: n }, (_, i) => `v${i}`);
            const parents: Parents = { v0: null };
            for (let i = 1; i < n; i += 1) {
                parents[`v${i}`] = `v${Math.floor(rand() * i)}`;
            }
            const states: Record<string, string> = {};
            for (const id of ids) {
                const hasChildren = Object.values(parents).includes(id);
                if (!hasChildren && id !== "v0") {
                    states[id] = String(Math.floor(rand() * 3));
                }
            }
            if (Object.keys(states).length === 0) {
                states[ids[ids.length - 1] as string] = "0";
            }
            const frames = [...mod.run({ parentMap: parents, ids, states })];
            checkFrames(frames);
            const final = frames[frames.length - 1] as VisualFrame;
            expect(final.meta["score"]).toBe(bruteScore(parents, ids, states));
        }
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("terminates on a cyclic parent map", () => {
        const frames = [...mod.run({ parentMap: { A: "B", B: "A" }, ids: ["A", "B"] })];
        expect(frames.length).toBeGreaterThan(0);
        expect(typeof frames[frames.length - 1]?.meta["score"]).toBe("number");
    });
});
