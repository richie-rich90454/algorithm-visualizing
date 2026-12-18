/**
 * predicate-abstraction.test.ts – Companion test for Predicate Abstraction.
 */
import { describe, expect, it } from "vitest";
import mod from "./predicate-abstraction";

function collect(input: unknown) {
    return [...mod.run(input)];
}

const predicates = [
    (x: number) => x === 0,
    (x: number) => x === 1,
    (x: number) => x === 2,
    (x: number) => x >= 3,
];
const alpha = (x: number) => predicates.map((predicate) => (predicate(x) ? "1" : "0")).join("");
const successors = (x: number) => (x < 3 ? [x + 1] : [0]);

describe("Predicate Abstraction", () => {
    it("matches an independent concrete exploration", () => {
        const frames = collect(mod.defaultInput);
        const final = frames[frames.length - 1]!;
        const reached = new Set<number>([0]);
        const stack = [0];
        while (stack.length > 0) {
            const state = stack.pop()!;
            for (const next of successors(state)) {
                if (!reached.has(next)) {
                    reached.add(next);
                    stack.push(next);
                }
            }
        }
        const expected = [...reached].map(alpha).sort();
        expect(final.meta.reachable).toEqual(expected);
        expect(final.meta.badReachable).toBe(reached.has(3));
    });

    it("emits well-formed frames with edges that reference present entities", () => {
        const frames = collect(mod.defaultInput);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe(mod.visualType);
            expect(typeof frame.meta).toBe("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(mod.pseudocode!.length);
            referenced.add(frame.codeLineNumber!);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...referenced].sort((a, b) => a - b)).toEqual(
            mod.pseudocode!.map((_, index) => index),
        );
    });

    it("terminates", () => {
        expect(collect(mod.defaultInput).length).toBeGreaterThan(0);
    });

    it("is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });
});
