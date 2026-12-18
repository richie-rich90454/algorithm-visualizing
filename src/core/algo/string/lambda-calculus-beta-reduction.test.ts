/**
 * lambda-calculus-beta-reduction.test.ts – Known normal forms, capture
 * avoidance, divergence, frame shape, determinism, and termination checks.
 */
import { describe, expect, it } from "vitest";
import mod from "./lambda-calculus-beta-reduction";
import type { VisualFrame } from "@/types";

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function normalize(term: string): string {
    const frames = collect({ term });
    return String(frames[frames.length - 1]?.meta["term"]);
}

describe("Lambda Calculus (Beta Reduction)", () => {
    it("reduces known terms to their normal forms", () => {
        expect(normalize("(\\x. x) y")).toBe("y");
        expect(normalize("(\\x. x x) (\\y. y)")).toBe("λy. y");
        expect(normalize("(\\x. \\y. x) y z")).toBe("y");
        expect(normalize("(\\f. \\x. f (f x)) (\\y. y)")).toBe("λx. x");
    });

    it("renames binders instead of capturing free variables", () => {
        const frames = collect({ term: "(\\x. \\y. x) y" });
        const last = frames[frames.length - 1];
        const text = String(last?.meta["term"]);
        expect(text).toBe("λy'. y");
        expect(text.endsWith(" y")).toBe(true);
        expect(normalize("(\\x. \\y. \\y'. x y) y")).toBe("λy''. λy'. y y''");
    });

    it("stops at the step limit for a divergent term", () => {
        const frames = collect({ term: "(\\x. x x) (\\x. x x)" });
        const last = frames[frames.length - 1];
        expect(last?.meta["normalForm"]).toBe(false);
        expect(last?.meta["stepLimitReached"]).toBe(true);
    });

    it("yields well-formed frames that reference every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lineCount = mod.pseudocode?.length ?? 0;
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("text");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
        });
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < lineCount; line += 1) expect(referenced.has(line)).toBe(true);
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        const second = collect(mod.defaultInput);
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
