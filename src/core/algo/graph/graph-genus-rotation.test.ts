/**
 * graph-genus-rotation.test.ts - Known genera and the Euler certificate.
 */

import { describe, expect, it } from "vitest";
import mod from "./graph-genus-rotation";
import type { VisualFrame } from "@/types";

type Graph = Record<string, string[]>;

function frames(graph: Graph): VisualFrame[] {
    return [...mod.run({ graph })];
}

function final(graph: Graph): VisualFrame {
    const list = frames(graph);
    return list[list.length - 1] as VisualFrame;
}

function checkFrames(list: VisualFrame[]): void {
    expect(list.length).toBeGreaterThan(0);
    list.forEach((frame, index) => {
        const ids = new Set(frame.entities.map((e) => e.id));
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
    const referenced = new Set(list.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(referenced.has(line)).toBe(true);
    }
}

describe("Graph Genus (Rotation Systems)", () => {
    it("finds genus 1 for K5 with a valid Euler certificate", () => {
        const graph = (mod.defaultInput as { graph: Graph }).graph;
        const list = frames(graph);
        checkFrames(list);
        const last = list[list.length - 1] as VisualFrame;
        expect(last.meta["genus"]).toBe(1);
        const v = last.meta["vertices"] as number;
        const e = last.meta["edges"] as number;
        const f = last.meta["faces"] as number;
        const c = last.meta["components"] as number;
        const g = last.meta["genus"] as number;
        expect(v - e + f).toBe(2 * c - 2 * g);
        expect(g).toBeGreaterThanOrEqual(last.meta["lowerBound"] as number);
    });

    it("matches known genera for small graphs", () => {
        const k4: Graph = {
            A: ["B", "C", "D"],
            B: ["A", "C", "D"],
            C: ["A", "B", "D"],
            D: ["A", "B", "C"],
        };
        expect(final(k4).meta["genus"]).toBe(0);

        const k33: Graph = {
            A: ["D", "E", "F"],
            B: ["D", "E", "F"],
            C: ["D", "E", "F"],
            D: ["A", "B", "C"],
            E: ["A", "B", "C"],
            F: ["A", "B", "C"],
        };
        expect(final(k33).meta["genus"]).toBe(1);

        const c5: Graph = {
            A: ["B", "E"],
            B: ["A", "C"],
            C: ["B", "D"],
            D: ["C", "E"],
            E: ["D", "A"],
        };
        expect(final(c5).meta["genus"]).toBe(0);

        const cube: Graph = {
            A: ["B", "D", "E"],
            B: ["A", "C", "F"],
            C: ["B", "D", "G"],
            D: ["A", "C", "H"],
            E: ["A", "F", "H"],
            F: ["B", "E", "G"],
            G: ["C", "F", "H"],
            H: ["D", "E", "G"],
        };
        expect(final(cube).meta["genus"]).toBe(0);

        const petersen: Graph = {
            A: ["B", "E", "F"],
            B: ["A", "C", "G"],
            C: ["B", "D", "H"],
            D: ["C", "E", "I"],
            E: ["D", "A", "J"],
            F: ["A", "H", "I"],
            G: ["B", "I", "J"],
            H: ["C", "F", "J"],
            I: ["D", "F", "G"],
            J: ["E", "G", "H"],
        };
        expect(final(petersen).meta["genus"]).toBe(1);
    });

    it("is additive over connected components", () => {
        const k5: Graph = {
            A: ["B", "C", "D", "E"],
            B: ["A", "C", "D", "E"],
            C: ["A", "B", "D", "E"],
            D: ["A", "B", "C", "E"],
            E: ["A", "B", "C", "D"],
        };
        const merged: Graph = { ...k5 };
        for (const [v, list] of Object.entries(k5)) merged[v] = [...list];
        merged["X"] = ["Y"];
        merged["Y"] = ["X"];
        expect(final(merged).meta["genus"]).toBe(1);
    });

    it("is deterministic and terminates", () => {
        const graph = (mod.defaultInput as { graph: Graph }).graph;
        const first = frames(graph);
        const second = frames(graph);
        expect(first.map((f) => f.description)).toEqual(second.map((f) => f.description));
        expect(first[first.length - 1]?.meta).toEqual(second[second.length - 1]?.meta);
        const generator = mod.run({ graph });
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(first.length);
        expect(generator.next().done).toBe(true);
    });
});
