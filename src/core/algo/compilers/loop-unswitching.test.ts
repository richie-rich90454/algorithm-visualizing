/**
 * loop-unswitching.test.ts - Independent operation-sequence oracle, branch
 * selection, frame shape, line coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./loop-unswitching";
import type { VisualFrame } from "@/types";

interface Input {
    tripCount: number;
    condition: boolean;
    thenBody: string[];
    elseBody: string[];
}

const input = mod.defaultInput as Input;

function collect(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

/** What the original loop executes: the chosen body once per iteration. */
function oracle({ tripCount, condition, thenBody, elseBody }: Input): string[] {
    const body = condition ? thenBody : elseBody;
    const executed: string[] = [];
    for (let i = 0; i < tripCount; i += 1) {
        for (const statement of body) executed.push(statement);
    }
    return executed;
}

/** Body operations parsed back out of the emitted instruction labels. */
function emitted(frames: VisualFrame[]): string[] {
    const operations: string[] = [];
    for (const entity of frames.at(-1)?.entities ?? []) {
        const match = /^i = \d+: (.*)$/.exec(entity.label);
        if (match) operations.push(match[1] as string);
    }
    return operations;
}

describe("Loop unswitching", () => {
    it("executes the same body operations as the original loop", () => {
        expect(emitted(collect(input))).toEqual(oracle(input));
    });

    it("selects the else body when the condition is false", () => {
        const value: Input = { ...input, condition: false };
        expect(emitted(collect(value))).toEqual(oracle(value));
    });

    it("evaluates the condition once and runs the chosen body n times", () => {
        const last = collect(input).at(-1)!;
        expect(last.meta["tests"]).toBe(1);
        expect(last.meta["bodyCopies"]).toBe(input.tripCount * input.thenBody.length);
        expect(last.meta["branch"]).toBe("then");
    });

    it("handles a zero trip count", () => {
        const frames = collect({ ...input, tripCount: 0 });
        expect(emitted(frames)).toEqual([]);
        expect(frames.at(-1)!.meta["bodyCopies"]).toBe(0);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const frames = collect(input);
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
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
