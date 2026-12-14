/**
 * lambda-lifting.test.ts - Independent closure oracle, invariants, frame shape,
 * line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./lambda-lifting";
import type { VisualFrame } from "@/types";

interface SourceFn {
    name: string;
    params: string[];
    uses: string[];
    calls: string[];
}
interface Input {
    globals: string[];
    functions: SourceFn[];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent oracle: grow free sets with plain arrays until nothing changes. */
function oracle({ globals, functions }: Input): Record<string, string[]> {
    const free: Record<string, string[]> = {};
    for (const fn of functions) {
        free[fn.name] = fn.uses.filter((v) => !fn.params.includes(v) && !globals.includes(v));
    }
    let changed = true;
    while (changed) {
        changed = false;
        for (const caller of functions) {
            for (const callee of caller.calls) {
                const calleeFree = free[callee] ?? [];
                const callerFree = free[caller.name] ?? [];
                for (const v of calleeFree) {
                    const visible =
                        caller.params.includes(v) ||
                        globals.includes(v) ||
                        callerFree.includes(v);
                    if (!visible && !callerFree.includes(v)) {
                        callerFree.push(v);
                        changed = true;
                    }
                }
                free[caller.name] = callerFree;
            }
        }
    }
    for (const key of Object.keys(free)) free[key] = [...new Set(free[key] ?? [])].sort();
    return free;
}

describe("Lambda Lifting", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent closure oracle", () => {
        const last = collect(input).at(-1)!;
        expect(last.meta["free"]).toEqual(oracle(input));
    });

    it("lifts each free variable into the parameter list", () => {
        const last = collect(input).at(-1)!;
        const params = last.meta["params"] as Record<string, string[]>;
        const free = last.meta["free"] as Record<string, string[]>;
        for (const fn of input.functions) {
            for (const p of fn.params) expect(params[fn.name]).toContain(p);
            for (const v of free[fn.name] ?? []) expect(params[fn.name]).toContain(v);
        }
    });

    it("leaves no use uncovered and supplies every callee free variable", () => {
        const last = collect(input).at(-1)!;
        const params = last.meta["params"] as Record<string, string[]>;
        const free = last.meta["free"] as Record<string, string[]>;
        for (const fn of input.functions) {
            for (const v of fn.uses) {
                expect(params[fn.name]!.includes(v) || input.globals.includes(v)).toBe(true);
            }
            for (const callee of fn.calls) {
                for (const v of free[callee] ?? []) {
                    expect(params[fn.name]!.includes(v) || input.globals.includes(v)).toBe(true);
                }
            }
        }
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities).toHaveLength(input.functions.length);
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(input))).toBe(JSON.stringify(collect(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
