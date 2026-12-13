/**
 * lyndon-tree.test.ts - Independent standard-factorization oracle, tree
 * validity, frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./lyndon-tree";
import type { VisualFrame } from "@/types";

function isLyndon(word: string): boolean {
    for (let start = 1; start < word.length; start += 1) {
        if (word >= word.slice(start)) return false;
    }
    return word.length > 0;
}

/** Independent oracle: split at the lexicographically smallest proper suffix. */
function oracleIntervals(word: string): string[] {
    const out: string[] = [];
    const visit = (lo: number, hi: number): void => {
        out.push(`${lo}-${hi}`);
        if (hi - lo === 1) return;
        let smallest = lo + 1;
        for (let start = lo + 2; start < hi; start += 1) {
            if (word.slice(start, hi) < word.slice(smallest, hi)) smallest = start;
        }
        visit(lo, smallest);
        visit(smallest, hi);
    };
    visit(0, word.length);
    return out.sort();
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Lyndon Tree", () => {
    it("matches an independent standard factorization", () => {
        for (const word of ["ababb", "aab", "abb", "aababb", "abc"]) {
            const last = collect({ word }).at(-1)!;
            expect(last.meta["word"]).toBe(word);
            expect((last.meta["intervals"] as string[]).sort()).toEqual(oracleIntervals(word));
        }
    });

    it("builds a binary tree over Lyndon factors", () => {
        const word = "ababb";
        const last = collect({ word }).at(-1)!;
        expect(last.meta["leaves"]).toBe(word.length);
        expect(last.meta["internal"]).toBe(word.length - 1);
        const entities = last.entities;
        expect(entities).toHaveLength(2 * word.length - 1);
        // Every non-root entity has exactly one incoming edge.
        const incoming = new Map<string, number>();
        for (const edge of last.edges) incoming.set(edge.targetId, (incoming.get(edge.targetId) ?? 0) + 1);
        for (const entity of entities) {
            const parent = entity.metadata["parentId"];
            if (parent === "root") {
                expect(incoming.get(entity.id) ?? 0).toBe(0);
            } else {
                expect(incoming.get(entity.id)).toBe(1);
            }
        }
        // Every internal node's substring is Lyndon.
        for (const entity of entities) {
            const lo = entity.metadata["lo"] as number;
            const hi = entity.metadata["hi"] as number;
            expect(isLyndon(word.slice(lo, hi))).toBe(true);
        }
    });

    it("falls back to the default for a non-Lyndon word", () => {
        const last = collect({ word: "banana" }).at(-1)!;
        expect(last.meta["word"]).toBe("ababb");
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            referenced.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lines.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeGreaterThan(1);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
