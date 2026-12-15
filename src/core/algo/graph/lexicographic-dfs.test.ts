/**
 * lexicographic-dfs.test.ts – Structural checks plus an independent
 * fixed-width string implementation of LexDFS as the oracle.
 */

import { describe, expect, it } from "vitest";
import mod from "./lexicographic-dfs";

const VERTICES = ["A", "B", "C", "D", "E", "F"];
const ADJACENCY: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "D"],
    C: ["A", "E"],
    D: ["B", "F"],
    E: ["C", "F"],
    F: ["D", "E"],
};

function framesOf(input: unknown) {
    return [...mod.run(input)];
}

/** Independent oracle: labels are concatenated fixed-width tokens. */
function oracleOrder(): string[] {
    const labels = new Map<string, string>(VERTICES.map((vertex) => [vertex, ""]));
    const numbered = new Set<string>();
    const order: string[] = [];
    for (let index = 0; index < VERTICES.length; index += 1) {
        let pick: string | null = null;
        for (const vertex of VERTICES) {
            if (numbered.has(vertex)) continue;
            if (pick === null) {
                pick = vertex;
                continue;
            }
            const a = labels.get(vertex) as string;
            const b = labels.get(pick) as string;
            if (a > b || (a === b && vertex < pick)) pick = vertex;
        }
        const chosen = pick as string;
        numbered.add(chosen);
        order.push(chosen);
        const token = String(VERTICES.length - index).padStart(3, "0");
        for (const neighbor of ADJACENCY[chosen] ?? []) {
            if (numbered.has(neighbor)) continue;
            labels.set(neighbor, token + (labels.get(neighbor) as string));
        }
    }
    return order;
}

describe("Lexicographic DFS", () => {
    it("emits well-formed graph frames that reference every pseudocode line", () => {
        const frames = framesOf(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(6);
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

    it("matches the independent LexDFS oracle and is a permutation", () => {
        const final = framesOf(mod.defaultInput).at(-1)!;
        const order = String(final.meta.order).split(",");
        expect(order).toEqual(oracleOrder());
        expect(new Set(order).size).toBe(VERTICES.length);
    });

    it("terminates and is deterministic", () => {
        const first = framesOf(mod.defaultInput);
        const second = framesOf(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
