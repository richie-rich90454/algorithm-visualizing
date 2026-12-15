/**
 * cordial-labeling.test.ts - Independent exhaustive oracle, frame shape, and
 * determinism checks for Cordial Labeling on the 4-cycle.
 */

import { describe, expect, it } from "vitest";
import mod from "./cordial-labeling";

const VERTICES = ["A", "B", "C", "D"];
const EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "A"],
];

/** Independent oracle: first cordial binary string in vertex order, or null. */
function oracle(): number[] | null {
    const labels: number[] = [];
    const visit = (v: number): number[] | null => {
        if (v === VERTICES.length) {
            const map = new Map(VERTICES.map((name, i) => [name, labels[i]!]));
            const v0 = labels.filter((x) => x === 0).length;
            const v1 = labels.filter((x) => x === 1).length;
            let e0 = 0;
            let e1 = 0;
            for (const [u, w] of EDGES) {
                if (map.get(u) === 0 && map.get(w) === 0) e0 += 1;
                if (map.get(u) === 1 && map.get(w) === 1) e1 += 1;
            }
            return Math.abs(v0 - v1) <= 1 && Math.abs(e0 - e1) <= 1 ? [...labels] : null;
        }
        for (const bit of [0, 1]) {
            labels[v] = bit;
            const found = visit(v + 1);
            if (found) return found;
        }
        return null;
    };
    return visit(0);
}

function frames() {
    return [...mod.run(mod.defaultInput)];
}

describe("Cordial Labeling", () => {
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

    it("matches the exhaustive oracle and satisfies both balance conditions", () => {
        const expected = oracle();
        const last = frames().at(-1)!;
        expect(expected).not.toBeNull();
        expect(last.meta.cordial).toBe(expected !== null);
        const labels = new Map(
            String(last.meta.labels)
                .split(", ")
                .map((entry) => entry.split(":") as [string, string])
                .map(([v, c]) => [v, Number(c)]),
        );
        expect(VERTICES.map((v) => labels.get(v))).toEqual(expected);
        const v0 = [...labels.values()].filter((x) => x === 0).length;
        const v1 = [...labels.values()].filter((x) => x === 1).length;
        let e0 = 0;
        let e1 = 0;
        for (const [u, v] of EDGES) {
            if (labels.get(u) === 0 && labels.get(v) === 0) e0 += 1;
            if (labels.get(u) === 1 && labels.get(v) === 1) e1 += 1;
        }
        expect(Math.abs(v0 - v1)).toBeLessThanOrEqual(1);
        expect(Math.abs(e0 - e1)).toBeLessThanOrEqual(1);
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
