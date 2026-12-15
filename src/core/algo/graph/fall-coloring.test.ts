/**
 * fall-coloring.test.ts - Independent brute-force oracle, frame shape, and
 * determinism checks for Fall Coloring on the default 6-cycle.
 */

import { describe, expect, it } from "vitest";
import mod from "./fall-coloring";

const VERTICES = ["A", "B", "C", "D", "E", "F"];
const EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "F"],
    ["F", "A"],
];

const ADJACENCY = new Map<string, string[]>(VERTICES.map((v) => [v, []]));
for (const [u, v] of EDGES) {
    ADJACENCY.get(u)!.push(v);
    ADJACENCY.get(v)!.push(u);
}

/** Independent oracle: smallest k with a proper coloring where every closed
 *  neighborhood contains all k colors. */
function oracle(): number | null {
    for (let k = 1; k <= VERTICES.length; k += 1) {
        const total = k ** VERTICES.length;
        for (let code = 0; code < total; code += 1) {
            const colors = new Map<string, number>();
            let value = code;
            for (const v of VERTICES) {
                colors.set(v, value % k);
                value = Math.floor(value / k);
            }
            let proper = true;
            for (const [u, v] of EDGES) {
                if (colors.get(u) === colors.get(v)) proper = false;
            }
            if (!proper) continue;
            let fall = true;
            for (const v of VERTICES) {
                const seen = new Set<number>([colors.get(v)!]);
                for (const w of ADJACENCY.get(v)!) seen.add(colors.get(w)!);
                if (seen.size !== k) fall = false;
            }
            if (fall) return k;
        }
    }
    return null;
}

function frames() {
    return [...mod.run(mod.defaultInput)];
}

describe("Fall Coloring", () => {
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

    it("matches the brute-force fall chromatic number with a valid coloring", () => {
        const last = frames().at(-1)!;
        expect(last.meta.k).toBe(oracle());
        const colors = new Map(
            String(last.meta.colors)
                .split(", ")
                .map((entry) => entry.split(":") as [string, string])
                .map(([v, c]) => [v, Number(c)]),
        );
        const k = last.meta.k as number;
        for (const [u, v] of EDGES) expect(colors.get(u)).not.toBe(colors.get(v));
        for (const v of VERTICES) {
            const seen = new Set<number>([colors.get(v)!]);
            for (const w of ADJACENCY.get(v)!) seen.add(colors.get(w)!);
            expect(seen.size).toBe(k);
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
