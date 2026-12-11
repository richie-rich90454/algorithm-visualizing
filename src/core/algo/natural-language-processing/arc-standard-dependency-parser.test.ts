/**
 * arc-standard-dependency-parser.test.ts - Head reconstruction, tree
 * invariants, projectivity, frame shape, pseudocode coverage, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./arc-standard-dependency-parser";
import type { VisualFrame } from "@/types";

interface Input {
    tokens: string[];
    heads: number[];
}

function framesOf(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function crosses(first: [number, number], second: [number, number]): boolean {
    const a = Math.min(first[0], first[1]);
    const b = Math.max(first[0], first[1]);
    const c = Math.min(second[0], second[1]);
    const d = Math.max(second[0], second[1]);
    return (a < c && c < b && b < d) || (c < a && a < d && d < b);
}

describe("Arc-Standard Dependency Parser", () => {
    const input = mod.defaultInput as Input;
    const n = input.tokens.length;

    it("reconstructs exactly the gold heads", () => {
        const meta = framesOf(input).at(-1)!.meta;
        const arcs = meta["arcs"] as Array<[number, number]>;
        const heads = new Array<number>(n + 1).fill(-1);
        for (const [head, dependent] of arcs) {
            heads[dependent] = head;
        }
        for (let token = 1; token <= n; token += 1) {
            expect(heads[token]).toBe(input.heads[token - 1]);
        }
    });

    it("gives every token one head and no crossing arcs", () => {
        const arcs = framesOf(input).at(-1)!.meta["arcs"] as Array<[number, number]>;
        expect(arcs.length).toBe(n);
        const dependents = new Set(arcs.map((arc) => arc[1]));
        expect(dependents.size).toBe(n);
        for (let i = 0; i < arcs.length; i += 1) {
            for (let j = i + 1; j < arcs.length; j += 1) {
                expect(crosses(arcs[i]!, arcs[j]!)).toBe(false);
            }
        }
    });

    it("emits well-formed graph frames and references every pseudocode line", () => {
        const frames = framesOf(input);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBe(n + 1);
            expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(edge.directed).toBe(true);
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        expect(framesOf(input)).toEqual(framesOf(input));
        const generator = mod.run(input);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBe(framesOf(input).length);
        expect(generator.next().done).toBe(true);
    });
});
