/**
 * rainbow-connection-number.test.ts - Independent simple-path oracle, frame
 * shape, and determinism checks for the Rainbow Connection Number on C5.
 */

import { describe, expect, it } from "vitest";
import mod from "./rainbow-connection-number";

const VERTICES = ["A", "B", "C", "D", "E"];
const EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "A"],
];

const NEIGHBORS = new Map<string, Array<{ to: string; edge: number }>>(
    VERTICES.map((v) => [v, []]),
);
EDGES.forEach(([u, v], e) => {
    NEIGHBORS.get(u)!.push({ to: v, edge: e });
    NEIGHBORS.get(v)!.push({ to: u, edge: e });
});

/** Independent checker: enumerate simple paths and look for a rainbow one. */
function connected(colors: number[]): boolean {
    for (const start of VERTICES) {
        for (const target of VERTICES) {
            if (start === target) continue;
            const path = (at: string, seen: Set<string>, used: number[]): boolean => {
                if (at === target) return true;
                for (const { to, edge } of NEIGHBORS.get(at)!) {
                    if (seen.has(to) || used.includes(colors[edge]!)) continue;
                    seen.add(to);
                    used.push(colors[edge]!);
                    if (path(to, seen, used)) return true;
                    used.pop();
                    seen.delete(to);
                }
                return false;
            };
            if (!path(start, new Set([start]), [])) return false;
        }
    }
    return true;
}

/** Independent oracle: smallest k with a rainbow-connected coloring. */
function oracle(): number {
    for (let k = 1; k <= EDGES.length; k += 1) {
        const colors = new Array<number>(EDGES.length).fill(0);
        const assign = (e: number): boolean => {
            if (e === EDGES.length) return connected(colors);
            for (let c = 0; c < k; c += 1) {
                colors[e] = c;
                if (assign(e + 1)) return true;
            }
            return false;
        };
        if (assign(0)) return k;
    }
    return EDGES.length;
}

function frames() {
    return [...mod.run(mod.defaultInput)];
}

describe("Rainbow Connection Number", () => {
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

    it("matches the simple-path oracle and the witness is rainbow-connected", () => {
        const expected = oracle();
        const last = frames().at(-1)!;
        expect(last.meta.k).toBe(expected);
        const witness = String(last.meta.witness)
            .split(",")
            .map((value) => Number(value) - 1);
        expect(witness.length).toBe(EDGES.length);
        expect(connected(witness)).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
