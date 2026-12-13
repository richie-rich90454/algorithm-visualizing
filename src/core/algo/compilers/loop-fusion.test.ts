/**
 * loop-fusion.test.ts - Independent dependence oracle, semantic equivalence
 * of the fused and separate orders, frame shape, line coverage, determinism,
 * and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./loop-fusion";
import type { VisualFrame } from "@/types";

interface Stmt {
    def: string;
    uses: string[];
}

interface Input {
    tripCount: number;
    loopA: Stmt[];
    loopB: Stmt[];
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent dependence oracle: plain set intersections in both directions. */
function oracle(input: Input): { aToB: string[]; bToA: string[]; fused: boolean } {
    const defsA = new Set(input.loopA.map((s) => s.def));
    const defsB = new Set(input.loopB.map((s) => s.def));
    const usesA = new Set(input.loopA.flatMap((s) => s.uses));
    const usesB = new Set(input.loopB.flatMap((s) => s.uses));
    const aToB = [...defsA].filter((v) => usesB.has(v)).sort();
    const bToA = [...defsB].filter((v) => usesA.has(v)).sort();
    return { aToB, bToA, fused: aToB.length === 0 && bToA.length === 0 };
}

/** Execute a loop nest as a map update: def = sum(uses) + 1. */
function simulate(input: Input, fused: boolean, initial: Record<string, number>): Record<string, number> {
    const env = new Map<string, number>(Object.entries(initial));
    const value = (name: string): number => env.get(name) ?? 0;
    const runStmt = (stmt: Stmt): void => {
        env.set(stmt.def, stmt.uses.reduce((sum, use) => sum + value(use), 0) + 1);
    };
    for (let i = 0; i < input.tripCount; i += 1) {
        if (fused) {
            input.loopA.forEach(runStmt);
            input.loopB.forEach(runStmt);
        } else {
            input.loopA.forEach(runStmt);
        }
    }
    if (!fused) {
        for (let i = 0; i < input.tripCount; i += 1) input.loopB.forEach(runStmt);
    }
    return Object.fromEntries(env);
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(0);
    const statements = input.loopA.length + input.loopB.length;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(statements);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(2);
    });
}

describe("Loop Fusion", () => {
    const input = mod.defaultInput as Input;

    it("matches the independent dependence oracle", () => {
        const final = drain(input).at(-1)!;
        const expected = oracle(input);
        expect(final.meta["aToB"]).toEqual(expected.aToB);
        expect(final.meta["bToA"]).toEqual(expected.bToA);
        expect(final.meta["decision"]).toBe(expected.fused ? "fuse" : "keep");
    });

    it("preserves semantics when it fuses", () => {
        const initial = { x: 2, y: 5 };
        expect(oracle(input).fused).toBe(true);
        expect(simulate(input, true, initial)).toEqual(simulate(input, false, initial));
    });

    it("refuses to fuse a dependent nest, where the orders differ", () => {
        const dependent: Input = {
            tripCount: 3,
            loopA: [{ def: "a", uses: ["a"] }],
            loopB: [{ def: "b", uses: ["b", "a"] }],
        };
        const final = drain(dependent).at(-1)!;
        expect(final.meta["decision"]).toBe("keep");
        expect(final.meta["aToB"]).toEqual(["a"]);
        const initial = { a: 0, b: 0 };
        expect(simulate(dependent, true, initial)).not.toEqual(simulate(dependent, false, initial));
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(input);
        checkFrames(frames, input);
        const seen = new Set(frames.map((f) => f.codeLineNumber));
        expect([...seen].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(
            (mod.pseudocode ?? []).map((_, index) => index),
        );
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain(input))).toBe(JSON.stringify(drain(input)));
        const generator = mod.run(input);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
