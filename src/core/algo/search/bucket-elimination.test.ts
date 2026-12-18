import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./bucket-elimination";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function valid(coloring: number[], edges: Array<[number, number]>): boolean {
    return edges.every(([u, v]) => coloring[u] !== coloring[v]);
}

function brute(n: number, colors: number, edges: Array<[number, number]>): number[] | null {
    const total = colors ** n;
    for (let code = 0; code < total; code += 1) {
        let rest = code;
        const coloring: number[] = [];
        for (let i = 0; i < n; i += 1) {
            coloring.push(rest % colors);
            rest = Math.floor(rest / colors);
        }
        if (valid(coloring, edges)) return coloring;
    }
    return null;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        for (const entity of frame.entities) expect(entity.type).toBe("cell");
    });
}

describe("Bucket Elimination", () => {
    it("emits well-formed frames and terminates", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames);
        expect(frames.length).toBeLessThan(500);
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set(
            collect(mod.defaultInput).map((frame) => frame.codeLineNumber as number),
        );
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    });

    it("finds a valid coloring on the default input", () => {
        const { numVariables, colors, edges } = mod.defaultInput as {
            numVariables: number;
            colors: number;
            edges: Array<[number, number]>;
        };
        const last = collect(mod.defaultInput).pop() as VisualFrame;
        expect(Boolean(last.meta.satisfiable)).toBe(brute(numVariables, colors, edges) !== null);
        const coloring = last.meta.coloring as number[];
        expect(coloring.length).toBe(numVariables);
        expect(valid(coloring, edges)).toBe(true);
        expect(Math.max(...coloring)).toBeLessThan(colors);
    });

    it("matches brute force across random graphs", () => {
        let seed = 555111;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        for (let trial = 0; trial < 120; trial += 1) {
            const n = next() % 7;
            const colors = 1 + (next() % 3);
            const m = next() % 8;
            const edges: Array<[number, number]> = Array.from({ length: m }, () => {
                if (n === 0) return [0, 0] as [number, number];
                return [next() % n, next() % n] as [number, number];
            });
            const frames = collect({ numVariables: n, colors, edges });
            checkFrames(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            const expected = brute(n, colors, edges);
            expect(Boolean(last.meta.satisfiable)).toBe(expected !== null);
            if (expected !== null) {
                const coloring = last.meta.coloring as number[];
                expect(valid(coloring, edges)).toBe(true);
            } else {
                expect(last.meta.coloring).toBe(null);
            }
        }
    });

    it("handles a graph with no edges", () => {
        const last = collect({ numVariables: 3, colors: 2, edges: [] }).pop() as VisualFrame;
        expect(Boolean(last.meta.satisfiable)).toBe(true);
        expect(valid(last.meta.coloring as number[], [])).toBe(true);
    });

    it("detects a self-loop and a two-color triangle", () => {
        expect(
            Boolean(
                collect({ numVariables: 2, colors: 3, edges: [[0, 0]] }).pop()?.meta.satisfiable,
            ),
        ).toBe(false);
        expect(
            Boolean(
                collect({
                    numVariables: 3,
                    colors: 2,
                    edges: [
                        [0, 1],
                        [1, 2],
                        [0, 2],
                    ],
                }).pop()?.meta.satisfiable,
            ),
        ).toBe(false);
    });

    it("is deterministic", () => {
        const a = collect(mod.defaultInput).map((frame) => frame.description);
        const b = collect(mod.defaultInput).map((frame) => frame.description);
        expect(a).toEqual(b);
    });
});
