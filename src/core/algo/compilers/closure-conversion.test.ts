/**
 * closure-conversion.test.ts - Independent subtree oracle for free variables,
 * environment construction, frame shape, line coverage, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./closure-conversion";

interface Fn {
    name: string;
    params: string[];
    locals: string[];
    uses: string[];
    nested: string[];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/**
 * Independent specification: collect every name used anywhere in a function's
 * subtree and every name bound anywhere in it, then free = used minus bound.
 * This is a direct set computation with no bottom-up union.
 */
function oracle(functions: Fn[]): Record<string, string[]> {
    const byName = new Map(functions.map((fn) => [fn.name, fn]));
    const result: Record<string, string[]> = {};
    for (const start of functions) {
        const used = new Set<string>();
        const bound = new Set<string>();
        const stack = [start.name];
        const seen = new Set<string>();
        while (stack.length > 0) {
            const name = stack.pop() as string;
            if (seen.has(name)) continue;
            seen.add(name);
            const fn = byName.get(name);
            if (!fn) continue;
            for (const value of fn.uses) used.add(value);
            for (const value of [...fn.params, ...fn.locals]) bound.add(value);
            stack.push(...fn.nested);
        }
        result[start.name] = [...used].filter((value) => !bound.has(value)).sort();
    }
    return result;
}

function variablesOf(functions: Fn[]): string[] {
    return [...new Set(functions.flatMap((fn) => [...fn.params, ...fn.locals, ...fn.uses]))].sort();
}

function checkFrames(frames: VisualFrame[], functions: Fn[]): Set<number> {
    const lines = new Set<number>();
    const code = mod.pseudocode ?? [];
    const variables = variablesOf(functions);
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(functions.length * variables.length);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.meta["rows"]).toBe(functions.length);
        expect(frame.meta["cols"]).toBe(variables.length);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        lines.add(frame.codeLineNumber as number);
    });
    return lines;
}

describe("Closure Conversion", () => {
    const input = mod.defaultInput as { functions: Fn[] };

    it("matches the independent subtree oracle", () => {
        const frames = collect();
        checkFrames(frames, input.functions);
        const last = frames.at(-1)!;
        expect(last.meta["freeSets"]).toEqual(oracle(input.functions));
    });

    it("builds each environment as the sorted free set", () => {
        const last = collect().at(-1)!;
        const freeSets = oracle(input.functions);
        expect(last.meta["envs"]).toEqual(
            Object.fromEntries(Object.entries(freeSets).map(([name, values]) => [name, [...values].sort()])),
        );
    });

    it("handles deeper nesting and shadowing", () => {
        const nested: Fn[] = [
            { name: "a", params: ["p"], locals: ["q"], uses: ["p"], nested: ["b"] },
            { name: "b", params: ["p"], locals: [], uses: ["q", "p"], nested: ["c"] },
            { name: "c", params: [], locals: ["r"], uses: ["p", "q", "r"], nested: [] },
        ];
        const last = collect({ functions: nested }).at(-1)!;
        expect(last.meta["freeSets"]).toEqual(oracle(nested));
        // b rebinds p, so c's use of p is captured by b, not by a.
        expect((last.meta["freeSets"] as Record<string, string[]>)["b"]).toEqual(["q"]);
    });

    it("captures nothing when every use is bound locally", () => {
        const closed: Fn[] = [
            { name: "solo", params: ["x"], locals: ["y"], uses: ["x", "y"], nested: [] },
        ];
        const last = collect({ functions: closed }).at(-1)!;
        expect(last.meta["freeSets"]).toEqual({ solo: [] });
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = checkFrames(collect(), input.functions);
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
