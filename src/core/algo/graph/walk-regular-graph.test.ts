/**
 * walk-regular-graph.test.ts - Independent matrix-power oracle, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./walk-regular-graph";
import type { VisualFrame } from "@/types";

type Adjacency = Record<string, string[]>;

function verticesOf(adjacency: Adjacency): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function oracleWalkRegular(adjacency: Adjacency): boolean {
    const vertices = verticesOf(adjacency);
    const n = vertices.length;
    const index = new Map(vertices.map((v, i) => [v, i]));
    const A = Array.from({ length: n }, () => new Array<number>(n).fill(0));
    for (const [from, targets] of Object.entries(adjacency)) {
        for (const to of targets) {
            if (from === to || !index.has(from) || !index.has(to)) continue;
            const i = index.get(from) as number;
            const j = index.get(to) as number;
            A[i]![j] = 1;
            A[j]![i] = 1;
        }
    }
    const multiply = (a: number[][], b: number[][]): number[][] =>
        Array.from({ length: n }, (_, i) =>
            Array.from({ length: n }, (_, j) => {
                let sum = 0;
                for (let k = 0; k < n; k += 1) sum += (a[i]?.[k] ?? 0) * (b[k]?.[j] ?? 0);
                return sum;
            }),
        );
    let power = A.map((row) => [...row]);
    for (let k = 1; k <= n - 1; k += 1) {
        if (k > 1) power = multiply(power, A);
        const diagonal = Array.from({ length: n }, (_, i) => power[i]?.[i] ?? 0);
        if (!diagonal.every((value) => value === diagonal[0])) return false;
    }
    return true;
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
}

describe("Walk-Regular Graph Recognition", () => {
    it("matches an independent matrix-power oracle", () => {
        const graphs: Adjacency[] = [
            (mod.defaultInput as { graph: Adjacency }).graph,
            { A: ["B", "E"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D", "A"] },
            { A: ["B", "C", "D"], B: ["A", "C", "D"], C: ["A", "B", "D"], D: ["A", "B", "C"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            {
                A: ["D", "E", "F"],
                B: ["D", "E", "F"],
                C: ["D", "E", "F"],
                D: ["A", "B", "C"],
                E: ["A", "B", "C"],
                F: ["A", "B", "C"],
            },
            // 4-cycle A-F-B-G plus triangle C-D-E: regular of degree 2 but not walk-regular.
            {
                A: ["F", "G"],
                F: ["A", "B"],
                B: ["F", "G"],
                G: ["A", "B"],
                C: ["D", "E"],
                D: ["C", "E"],
                E: ["C", "D"],
            },
            { A: ["A"] },
            {},
        ];
        for (const graph of graphs) {
            const frames = collect({ graph });
            checkFrames(frames);
            expect(Boolean(frames.at(-1)?.meta["walkRegular"])).toBe(oracleWalkRegular(graph));
        }
    });

    it("separates the triangle vertices from the cycle vertices at length 3", () => {
        const graph: Adjacency = {
            A: ["F", "G"],
            F: ["A", "B"],
            B: ["F", "G"],
            G: ["A", "B"],
            C: ["D", "E"],
            D: ["C", "E"],
            E: ["C", "D"],
        };
        const frames = collect({ graph });
        const atThree = frames.find(
            (frame) => frame.meta["power"] === 3 && frame.meta["equal"] === false,
        );
        expect(atThree).toBeDefined();
        expect(frames.at(-1)?.meta["walkRegular"]).toBe(false);
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(mod.defaultInput).map((frame) => frame.description);
        const second = collect(mod.defaultInput).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const _frame of generator) frames += 1;
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
