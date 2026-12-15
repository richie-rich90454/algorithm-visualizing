/**
 * pseudoachromatic-number.test.ts - Independent exhaustive oracle, frame
 * shape, and determinism checks for the Pseudoachromatic Number on C5.
 */

import { describe, expect, it } from "vitest";
import mod from "./pseudoachromatic-number";

const VERTICES = ["A", "B", "C", "D", "E"];
const EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "A"],
];

/** Independent oracle: largest number of used colors in any coloring whose
 *  every color pair occurs on an edge. */
function oracle(): number {
    let best = 0;
    const total = VERTICES.length ** VERTICES.length;
    for (let code = 0; code < total; code += 1) {
        const colors = new Map<string, number>();
        let value = code;
        for (const v of VERTICES) {
            colors.set(v, value % VERTICES.length);
            value = Math.floor(value / VERTICES.length);
        }
        const used = new Set(colors.values());
        const pairs = new Set<string>();
        for (const [u, v] of EDGES) {
            const a = colors.get(u)!;
            const b = colors.get(v)!;
            if (a !== b) pairs.add(`${Math.min(a, b)}-${Math.max(a, b)}`);
        }
        let complete = true;
        for (const a of used) {
            for (const b of used) {
                if (a < b && !pairs.has(`${a}-${b}`)) complete = false;
            }
        }
        if (complete) best = Math.max(best, used.size);
    }
    return best;
}

function frames() {
    return [...mod.run(mod.defaultInput)];
}

describe("Pseudoachromatic Number", () => {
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

    it("matches the exhaustive oracle and ends in a pseudo-complete coloring", () => {
        const last = frames().at(-1)!;
        expect(last.meta.best).toBe(oracle());
        const colors = new Map(
            String(last.meta.colors)
                .split(", ")
                .map((entry) => entry.split(":") as [string, string])
                .map(([v, c]) => [v, Number(c)]),
        );
        const used = new Set(colors.values());
        const pairs = new Set<string>();
        for (const [u, v] of EDGES) {
            const a = colors.get(u)!;
            const b = colors.get(v)!;
            if (a !== b) pairs.add(`${Math.min(a, b)}-${Math.max(a, b)}`);
        }
        for (const a of used) {
            for (const b of used) {
                if (a < b) expect(pairs.has(`${a}-${b}`)).toBe(true);
            }
        }
        expect(used.size).toBe(oracle());
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
