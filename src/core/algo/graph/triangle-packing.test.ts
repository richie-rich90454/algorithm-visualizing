/**
 * triangle-packing.test.ts – Structural checks plus an independent brute-force
 * oracle over every subset of the triangles of the default graph.
 */

import { describe, expect, it } from "vitest";
import mod from "./triangle-packing";

const VERTICES = ["A", "B", "C", "D", "E"];
const ADJACENCY: Record<string, string[]> = {
    A: ["B", "C", "D", "E"],
    B: ["A", "C", "D"],
    C: ["A", "B", "E"],
    D: ["A", "B"],
    E: ["A", "C"],
};

function framesOf(input: unknown) {
    return [...mod.run(input)];
}

function hasEdge(u: string, v: string): boolean {
    return (ADJACENCY[u] ?? []).includes(v);
}

function triangles(): string[] {
    const result: string[] = [];
    for (let i = 0; i < VERTICES.length; i += 1) {
        for (let j = i + 1; j < VERTICES.length; j += 1) {
            for (let k = j + 1; k < VERTICES.length; k += 1) {
                const a = VERTICES[i] as string;
                const b = VERTICES[j] as string;
                const c = VERTICES[k] as string;
                if (hasEdge(a, b) && hasEdge(a, c) && hasEdge(b, c)) result.push(`${a}${b}${c}`);
            }
        }
    }
    return result;
}

function edgeSet(key: string): string[] {
    const [a, b, c] = key.split("");
    return [
        [a, b].sort().join("-"),
        [a, c].sort().join("-"),
        [b, c].sort().join("-"),
    ] as string[];
}

function oracleMaximum(): number {
    const list = triangles();
    let best = 0;
    for (let mask = 0; mask < 1 << list.length; mask += 1) {
        const used = new Set<string>();
        let count = 0;
        let ok = true;
        for (let index = 0; index < list.length; index += 1) {
            if ((mask & (1 << index)) === 0) continue;
            for (const edge of edgeSet(list[index] as string)) {
                if (used.has(edge)) {
                    ok = false;
                    break;
                }
                used.add(edge);
            }
            if (!ok) break;
            count += 1;
        }
        if (ok) best = Math.max(best, count);
    }
    return best;
}

describe("Triangle Packing", () => {
    it("emits well-formed graph frames that reference every pseudocode line", () => {
        const frames = framesOf(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(4);
        const lines = mod.pseudocode!.length;
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBe(VERTICES.length);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(lines);
            referenced.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
    });

    it("produces an edge-disjoint packing with the oracle-optimal size", () => {
        const final = framesOf(mod.defaultInput).at(-1)!;
        const chosen = String(final.meta.best).split(";").filter(Boolean);
        const used = new Set<string>();
        for (const key of chosen) {
            expect(triangles()).toContain(key);
            for (const edge of edgeSet(key)) {
                expect(used.has(edge)).toBe(false);
                used.add(edge);
            }
        }
        expect(chosen.length).toBe(oracleMaximum());
        expect(final.meta.bestCount).toBe(oracleMaximum());
    });

    it("terminates and is deterministic", () => {
        const first = framesOf(mod.defaultInput);
        const second = framesOf(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
