/** Hand-checked graph structure, frame shape, and termination for DOT parsing. */
import { describe, expect, it } from "vitest";
import mod from "./dot-graph-parser";
import type { VisualFrame } from "@/types";

function frames(source: string): VisualFrame[] {
    return [...mod.run({ source })];
}

function meta(source: string): Record<string, unknown> {
    const list = frames(source);
    return (list[list.length - 1]?.meta ?? {}) as Record<string, unknown>;
}

function checkShape(list: VisualFrame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(list.length).toBeGreaterThan(0);
    list.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("text");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.meta).toBeDefined();
        frame.entities.forEach((entity) => expect(entity.id).toBeTruthy());
    });
}

describe("DOT graph parser", () => {
    it("collects nodes, edges, attributes, and subgraphs", () => {
        const result = meta(String((mod.defaultInput as Record<string, unknown>).source));
        expect(result["valid"]).toBe(true);
        expect(result["directed"]).toBe(true);
        expect(result["nodes"]).toEqual(["a", "b", "c", "d"]);
        expect(result["edges"]).toEqual(["a->b", "c->d"]);
        expect(result["graphAttrs"]).toEqual(["rankdir"]);
    });

    it("parses an undirected graph with chained edges", () => {
        const result = meta("graph G { x -- y -- z; }");
        expect(result["directed"]).toBe(false);
        expect(result["nodes"]).toEqual(["x", "y", "z"]);
        expect(result["edges"]).toEqual(["x--y", "y--z"]);
    });

    it("accepts quoted identifiers and skips comments", () => {
        const result = meta('digraph { // leading\n "hello world" -> q; /* trailing */ }');
        expect(result["nodes"]).toEqual(["hello world", "q"]);
        expect(result["edges"]).toEqual(["hello world->q"]);
    });

    it("records graph, node, and edge defaults", () => {
        const result = meta("digraph { graph [rotate=90]; node [color=red]; edge [weight=1]; a -> b; }");
        expect(result["graphAttrs"]).toEqual(["rotate"]);
        expect(result["nodeDefaults"]).toEqual(["color"]);
        expect(result["edgeDefaults"]).toEqual(["weight"]);
    });

    it("reports malformed input without throwing", () => {
        for (const bad of ["", "not a graph", "digraph {", "digraph { a -> }", "digraph { a [x=1 }"]) {
            const list = frames(bad);
            expect(list.length).toBeGreaterThan(0);
            expect(list[list.length - 1]?.meta["valid"]).toBe(false);
        }
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(frames(String((mod.defaultInput as Record<string, unknown>).source)).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("has well-shaped frames and terminates", () => {
        const list = frames(String((mod.defaultInput as Record<string, unknown>).source));
        checkShape(list);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(list.length);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(frames(String((mod.defaultInput as Record<string, unknown>).source)))).toBe(
            JSON.stringify(frames(String((mod.defaultInput as Record<string, unknown>).source))),
        );
    });
});
