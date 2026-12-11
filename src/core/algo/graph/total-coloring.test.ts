/**
 * total-coloring.test.ts - Independent conflict-graph oracle, assignment
 * validation, frame shape, pseudocode coverage, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./total-coloring";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function verticesOf(adjacency: Adj): string[] {
    return [...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()])].sort();
}

function edgesOf(adjacency: Adj): Array<[string, string]> {
    const vs = verticesOf(adjacency);
    const seen = new Set<string>();
    const out: Array<[string, string]> = [];
    for (const a of vs) {
        for (const b of adjacency[a] ?? []) {
            if (!adjacency[b] || a === b) continue;
            const key = [a, b].sort().join("|");
            if (seen.has(key)) continue;
            seen.add(key);
            out.push([a, b]);
        }
    }
    return out;
}

type Element = { key: string; a: string; b: string };

function elementsOf(adjacency: Adj): Element[] {
    const vs = verticesOf(adjacency);
    return [
        ...vs.map((v) => ({ key: `v:${v}`, a: v, b: v })),
        ...edgesOf(adjacency).map(([a, b]) => ({ key: `e:${a}-${b}`, a, b })),
    ].sort((x, y) => x.key.localeCompare(y.key));
}

function conflictsOf(elements: Element[], adjacency: Adj): boolean[][] {
    const pairs = new Set(edgesOf(adjacency).map(([a, b]) => (a < b ? `${a}|${b}` : `${b}|${a}`)));
    const conflict = elements.map(() => elements.map(() => false));
    for (let i = 0; i < elements.length; i += 1) {
        for (let j = 0; j < elements.length; j += 1) {
            if (i === j) continue;
            const x = elements[i] as Element;
            const y = elements[j] as Element;
            const shareVertex = x.a === y.a || x.a === y.b || x.b === y.a || x.b === y.b;
            const adjacentVertices =
                x.key.startsWith("v:") &&
                y.key.startsWith("v:") &&
                pairs.has(x.a < y.a ? `${x.a}|${y.a}` : `${y.a}|${x.a}`);
            conflict[i]![j] = shareVertex || adjacentVertices;
        }
    }
    return conflict;
}

function bruteTotalChromaticNumber(adjacency: Adj): number {
    const elements = elementsOf(adjacency);
    const conflict = conflictsOf(elements, adjacency);
    const n = elements.length;
    const color = new Array<number>(n).fill(0);
    const tryK = (k: number): boolean => {
        const assign = (index: number, used: number): boolean => {
            if (index === n) return true;
            for (let c = 0; c <= Math.min(used, k - 1); c += 1) {
                let ok = true;
                for (let j = 0; j < index; j += 1) {
                    if (conflict[index]![j] && color[j] === c) {
                        ok = false;
                        break;
                    }
                }
                if (!ok) continue;
                color[index] = c;
                if (assign(index + 1, Math.max(used, c + 1))) return true;
            }
            return false;
        };
        return assign(0, 0);
    };
    for (let k = 1; k <= Math.max(1, n); k += 1) if (tryK(k)) return k;
    return n;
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

function parseAssignment(text: string): Map<string, number> {
    const out = new Map<string, number>();
    for (const chunk of text.split(",").filter(Boolean)) {
        const [key, value] = chunk.split("=");
        if (key && value !== undefined) out.set(key, Number(value));
    }
    return out;
}

describe("Total Coloring", () => {
    it("matches an independent conflict-graph chromatic number", () => {
        const graphs: Adj[] = [
            (mod.defaultInput as { graph: Adj }).graph,
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] },
            { A: ["B", "C"], B: ["A", "D"], C: ["A", "D"], D: ["B", "C"] },
        ];
        for (const graph of graphs) {
            const frames = collect({ graph, maxColors: 6 });
            checkFrames(frames);
            const meta = frames.at(-1)!.meta;
            expect(Number(meta["totalChromaticNumber"])).toBe(bruteTotalChromaticNumber(graph));
        }
    });

    it("emits a valid total coloring", () => {
        const graph = (mod.defaultInput as { graph: Adj }).graph;
        const frames = collect({ graph, maxColors: 6 });
        const meta = frames.at(-1)!.meta;
        const elements = elementsOf(graph);
        const conflict = conflictsOf(elements, graph);
        const colors = new Map<string, number>([
            ...parseAssignment(String(meta["vertexColors"])),
            ...parseAssignment(String(meta["edgeColors"])),
        ]);
        const colorOf = (element: Element): number | undefined =>
            element.key.startsWith("v:")
                ? colors.get(element.a)
                : colors.get(`${element.a}-${element.b}`);
        expect(elements.every((element) => colorOf(element) !== undefined)).toBe(true);
        elements.forEach((element, i) => {
            expect(colorOf(element)).toBeGreaterThanOrEqual(1);
            elements.forEach((other, j) => {
                if (i < j && conflict[i]![j]) {
                    expect(colorOf(element)).not.toBe(colorOf(other));
                }
            });
        });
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

    it("terminates cleanly on an empty graph", () => {
        const frames = collect({ graph: {} });
        checkFrames(frames);
        expect(Number(frames.at(-1)?.meta["totalChromaticNumber"])).toBe(0);
    });
});
