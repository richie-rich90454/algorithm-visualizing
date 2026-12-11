/**
 * dollo-parsimony.test.ts - Correctness, frame shape, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./dollo-parsimony";
import type { VisualFrame } from "@/types";

type Parents = Record<string, string | null>;

/** Brute force: enumerate internal states, allow at most one gain, minimize gains plus losses. */
function bruteScores(parents: Parents, ids: string[], states: Record<string, string>): number[] {
    const children = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const id of ids) {
        const parent = parents[id];
        if (parent && ids.includes(parent)) {
            children.get(parent)?.push(id);
        }
    }
    const internal = ids.filter((id) => (children.get(id) ?? []).length > 0);
    const root = ids.find((id) => !parents[id] || !ids.includes(parents[id] as string)) ?? ids[0];
    const characters = Math.max(0, ...Object.values(states).map((value) => value.length));
    const scores: number[] = [];
    for (let c = 0; c < characters; c += 1) {
        let best = Number.POSITIVE_INFINITY;
        for (let mask = 0; mask < 1 << internal.length; mask += 1) {
            const label = new Map<string, number>();
            internal.forEach((id, index) => label.set(id, (mask >> index) & 1));
            // A virtual parent of the root is fixed to 0, so a root labeled 1 counts as one gain.
            let gains = (label.get(root) ?? 0) === 1 ? 1 : 0;
            let losses = 0;
            for (const id of ids) {
                const parent = parents[id];
                if (!parent || !ids.includes(parent)) {
                    continue;
                }
                const from = label.get(parent) ?? 0;
                const to = children.get(id)?.length
                    ? (label.get(id) ?? 0)
                    : (states[id] ?? "")[c] === "1"
                      ? 1
                      : 0;
                if (from === 0 && to === 1) {
                    gains += 1;
                } else if (from === 1 && to === 0) {
                    losses += 1;
                }
            }
            if (gains <= 1) {
                best = Math.min(best, gains + losses);
            }
        }
        scores.push(best);
    }
    return scores;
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

describe("Dollo Parsimony", () => {
    it("scores the default character matrix", () => {
        const input = mod.defaultInput as {
            parentMap: Parents;
            ids: string[];
            states: Record<string, string>;
        };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const expected = bruteScores(input.parentMap, input.ids, input.states);
        expect(expected).toEqual([3, 1]);
        const finalMeta = frames[frames.length - 1]?.meta;
        expect(finalMeta?.["scores"]).toEqual(expected);
        expect(finalMeta?.["totalScore"]).toBe(4);
    });

    it("matches brute force on random trees and characters", () => {
        let seed = 37;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        const pick = (bound: number): number => Math.floor((rand() / 0x80000000) * bound);
        for (let t = 0; t < 50; t += 1) {
            const n = 2 + pick(8);
            const ids = Array.from({ length: n }, (_, i) => `v${i}`);
            const parents: Parents = { v0: null };
            for (let i = 1; i < n; i += 1) {
                parents[`v${i}`] = `v${pick(i)}`;
            }
            const children = new Set(Object.values(parents).filter(Boolean) as string[]);
            const leaves = ids.filter((id) => !children.has(id));
            const characters = 1 + pick(3);
            const states: Record<string, string> = {};
            for (const leaf of leaves) {
                let value = "";
                for (let c = 0; c < characters; c += 1) {
                    value += pick(2) === 0 ? "0" : "1";
                }
                states[leaf] = value;
            }
            const frames = [...mod.run({ parentMap: parents, ids, states })];
            checkFrames(frames);
            const finalMeta = frames[frames.length - 1]?.meta;
            expect(finalMeta?.["scores"]).toEqual(bruteScores(parents, ids, states));
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
