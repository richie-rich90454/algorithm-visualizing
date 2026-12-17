/**
 * upper-domination.test.ts - Independent subset-enumeration oracle, frame
 * shape, pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./upper-domination";
import type { VisualFrame } from "@/types";

const GRAPH: Record<string, string[]> = {
    A: ["B", "F"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "F"],
    F: ["E", "A"],
};

const LABELS = Object.keys(GRAPH).sort();

function closed(label: string): string[] {
    return [label, ...(GRAPH[label] ?? [])];
}

function dominates(set: Set<string>): boolean {
    return LABELS.every((label) => [label, ...(GRAPH[label] ?? [])].some((v) => set.has(v)));
}

function minimal(set: Set<string>): boolean {
    if (!dominates(set)) return false;
    for (const vertex of set) {
        const hasPrivate = closed(vertex).some(
            (target) =>
                ![...set].some((other) => other !== vertex && closed(other).includes(target)),
        );
        if (!hasPrivate) return false;
    }
    return true;
}

function oracleMaximum(): number {
    let best = 0;
    for (let mask = 0; mask < 2 ** LABELS.length; mask += 1) {
        const set = new Set<string>();
        LABELS.forEach((label, index) => {
            if ((mask & (1 << index)) !== 0) set.add(label);
        });
        if (minimal(set)) best = Math.max(best, set.size);
    }
    return best;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

describe("Upper Domination", () => {
    it("matches the independent subset-enumeration oracle", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.at(-1)?.meta["upperDomination"]).toBe(oracleMaximum());
        expect(oracleMaximum()).toBe(3);
    });

    it("returns a set that dominates and is minimal", () => {
        const final = collect(mod.defaultInput).at(-1)!;
        const best = new Set(final.meta["best"] as string[]);
        expect(dominates(best)).toBe(true);
        expect(minimal(best)).toBe(true);
        expect(best.size).toBe(final.meta["upperDomination"]);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
