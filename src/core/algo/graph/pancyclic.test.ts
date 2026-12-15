/**
 * pancyclic.test.ts - Independent subset-permutation oracle, frame shape, and
 * determinism checks for the Pancyclicity Check.
 */

import { describe, expect, it } from "vitest";
import mod from "./pancyclic";

const VERTICES = ["A", "B", "C", "D", "E"];
const EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "A"],
    ["A", "C"],
];

const ADJACENT = new Set(EDGES.flatMap(([u, v]) => [`${u}|${v}`, `${v}|${u}`]));

function permutations(values: string[]): string[][] {
    if (values.length <= 1) return [values];
    const result: string[][] = [];
    for (let i = 0; i < values.length; i += 1) {
        const rest = [...values.slice(0, i), ...values.slice(i + 1)];
        for (const tail of permutations(rest)) result.push([values[i]!, ...tail]);
    }
    return result;
}

/** Independent oracle: which lengths 3..n have a simple cycle. */
function oracle(): number[] {
    const present: number[] = [];
    const n = VERTICES.length;
    for (let L = 3; L <= n; L += 1) {
        let found = false;
        const choose = (start: number, subset: string[]): void => {
            if (found) return;
            if (subset.length === L) {
                for (const order of permutations(subset)) {
                    let ok = true;
                    for (let i = 0; i < order.length; i += 1) {
                        const a = order[i]!;
                        const b = order[(i + 1) % order.length]!;
                        if (!ADJACENT.has(`${a}|${b}`)) ok = false;
                    }
                    if (ok) found = true;
                }
                return;
            }
            for (let i = start; i < n; i += 1) choose(i + 1, [...subset, VERTICES[i]!]);
        };
        choose(0, []);
        if (found) present.push(L);
    }
    return present;
}

function frames() {
    return [...mod.run(mod.defaultInput)];
}

describe("Pancyclicity Check", () => {
    it("emits well-formed graph frames with in-range pseudocode lines", () => {
        const lines = mod.pseudocode!.length;
        const referenced = new Set<number>();
        frames().forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBe(VERTICES.length);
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

    it("matches the subset-permutation oracle", () => {
        const expected = oracle();
        const last = frames().at(-1)!;
        const lengths = String(last.meta.found).split(",").filter(Boolean).map(Number);
        expect(lengths).toEqual(expected);
        if (expected.length === VERTICES.length - 2) {
            expect(last.meta.missing).toBe(-1);
        } else {
            expect(last.meta.missing).toBeGreaterThanOrEqual(3);
        }
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
