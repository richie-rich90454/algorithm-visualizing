/**
 * scope-graph.test.ts – Scope Graph tests.
 *
 * The oracle is a direct while-loop over parent pointers on the plain input,
 * deliberately independent of the generator's traversal and highlighting.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./scope-graph";

interface Scope {
    id: number;
    parent: number | null;
    decls: Record<string, string>;
}

interface Query {
    from: number;
    name: string;
}

const input = mod.defaultInput as { scopes: Scope[]; queries: Query[] };

function oracleResolve(from: number, name: string): string | null {
    const byId = new Map(input.scopes.map((scope) => [scope.id, scope]));
    let current: number | null = from;
    while (current !== null) {
        const scope = byId.get(current);
        if (!scope) {
            return null;
        }
        const hit = scope.decls[name];
        if (hit !== undefined) {
            return hit;
        }
        current = scope.parent;
    }
    return null;
}

function drain(): VisualFrame[] {
    return [...mod.run(mod.defaultInput)];
}

describe("Scope Graph", () => {
    it("resolves every query exactly like the parent-chain oracle", () => {
        const answers = drain().filter((frame) => frame.codeLineNumber === 5);
        expect(answers.length).toBe(input.queries.length);
        for (const frame of answers) {
            const from = Number(frame.meta.from);
            const name = String(frame.meta.name);
            expect(frame.meta.resolved).toBe(oracleResolve(from, name));
        }
    });

    it("applies shadowing: the innermost declaration wins", () => {
        expect(oracleResolve(2, "x")).toBe("inner x");
        expect(oracleResolve(3, "x")).toBe("global x");
        expect(oracleResolve(3, "y")).toBe("function y");
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
            for (const edge of frame.edges) {
                expect(frame.entities.some((entity) => entity.id === edge.sourceId)).toBe(true);
                expect(frame.entities.some((entity) => entity.id === edge.targetId)).toBe(true);
            }
            for (const entity of frame.entities) {
                expect(typeof entity.label).toBe("string");
                expect(["node", "edge", "cell", "bar", "character"]).toContain(entity.type);
            }
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });

    it("terminates after a finite number of frames", () => {
        const generator = mod.run(mod.defaultInput);
        let steps = 0;
        for (const frame of generator) {
            expect(frame.stepNumber).toBe(steps);
            steps += 1;
        }
        expect(steps).toBeGreaterThan(0);
    });
});
