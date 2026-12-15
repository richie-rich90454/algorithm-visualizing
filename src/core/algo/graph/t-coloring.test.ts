/**
 * t-coloring.test.ts – Structural checks plus an independent brute-force
 * oracle for the minimum span on the default 5-cycle with T = {0, 1}.
 */

import { describe, expect, it } from "vitest";
import mod from "./t-coloring";

const VERTICES = ["A", "B", "C", "D", "E"];
const ADJACENCY: Record<string, string[]> = {
    A: ["B", "E"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "A"],
};
const FORBIDDEN = new Set([0, 1]);

function framesOf(input: unknown) {
    return [...mod.run(input)];
}

function legal(colors: Map<string, number>): boolean {
    for (const u of VERTICES) {
        for (const v of ADJACENCY[u] ?? []) {
            if (u >= v) continue;
            if (FORBIDDEN.has(Math.abs((colors.get(u) as number) - (colors.get(v) as number)))) {
                return false;
            }
        }
    }
    return true;
}

function oracleSpan(): number {
    for (let span = 0; span <= 10; span += 1) {
        const colors = new Map<string, number>();
        const search = (index: number): boolean => {
            if (index === VERTICES.length) return legal(colors);
            const vertex = VERTICES[index] as string;
            for (let color = 0; color <= span; color += 1) {
                colors.set(vertex, color);
                if (search(index + 1)) return true;
                colors.delete(vertex);
            }
            return false;
        };
        if (search(0)) return span;
    }
    return -1;
}

describe("T-Coloring", () => {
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

    it("matches the brute-force minimum span and stays legal", () => {
        const final = framesOf(mod.defaultInput).at(-1)!;
        const entries = String(final.meta.colors)
            .split(",")
            .filter(Boolean)
            .map((entry) => entry.split(":"));
        const colors = new Map(entries.map(([vertex, color]) => [vertex, Number(color)]));
        expect(colors.size).toBe(VERTICES.length);
        expect(legal(colors)).toBe(true);
        expect(Math.max(...colors.values())).toBe(oracleSpan());
        expect(final.meta.span).toBe(oracleSpan());
    });

    it("terminates and is deterministic", () => {
        const first = framesOf(mod.defaultInput);
        const second = framesOf(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
