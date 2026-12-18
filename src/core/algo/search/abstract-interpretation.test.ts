/**
 * abstract-interpretation.test.ts – Concrete-join oracle.
 *
 * For a small initial value the oracle enumerates every concrete path,
 * collects the values that can reach each block, and joins them into
 * bottom / constant / top. The analysis must produce exactly that abstraction.
 */

import { describe, expect, it } from "vitest";
import abstractInterpretation from "./abstract-interpretation";

function drain(input: unknown) {
    return [...abstractInterpretation.run(input)];
}

function referencedLines(frames: ReturnType<typeof drain>): number[] {
    return [...new Set(frames.map((frame) => frame.codeLineNumber ?? -1))].sort((a, b) => a - b);
}

const VARIABLES = ["a", "b", "c", "d", "e"];
const SUCCESSORS: number[][] = [[1], [2], [3, 4], [5], [5], [6], []];

function concreteJoin(initial: number): Array<Record<string, string>> {
    const collected: Array<Array<Record<string, number>>> = Array.from({ length: 7 }, () => []);

    const visit = (block: number, state: Record<string, number>): void => {
        collected[block]?.push({ ...state });
        const out: Record<string, number> = { ...state };
        if (block === 0) {
            out.a = initial;
            out.b = 3;
        } else if (block === 1) {
            out.c = (out.a as number) + (out.b as number);
        } else if (block === 3) {
            out.d = (out.c as number) * 2;
        } else if (block === 4) {
            out.d = 1;
        } else if (block === 5) {
            out.e = (out.d as number) + 1;
        }

        for (const successor of SUCCESSORS[block] ?? []) {
            visit(successor, out);
        }
    };

    visit(0, {});

    return collected.map((states) => {
        const result: Record<string, string> = {};
        for (const variable of VARIABLES) {
            const values = new Set(
                states.map((state) => state[variable]).filter((value) => value !== undefined),
            );
            result[variable] =
                values.size === 0 ? "⊥" : values.size === 1 ? String([...values][0]) : "⊤";
        }
        return result;
    });
}

describe("AbstractInterpretation", () => {
    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(abstractInterpretation.defaultInput);
        const pseudo = abstractInterpretation.pseudocode ?? [];

        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(typeof frame.description).toBe("string");
            expect(frame.layout).toBe("grid");
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(pseudo.length);
        });

        expect(referencedLines(frames)).toEqual(pseudo.map((_, index) => index));
        expect(frames.length).toBeLessThan(2000);
    });

    it("is deterministic", () => {
        const first = drain(abstractInterpretation.defaultInput);
        const second = drain(abstractInterpretation.defaultInput);
        expect(JSON.stringify(second)).toBe(JSON.stringify(first));
    });

    it("matches the join of all concrete paths", () => {
        for (const initial of [2, 7, -3]) {
            const states = drain({ initial }).at(-1)?.meta.states as Array<Record<string, string>>;
            expect(states).toEqual(concreteJoin(initial));
        }
    });

    it("is sound even when it loses precision", () => {
        const states = drain({ initial: 2 }).at(-1)?.meta.states as Array<Record<string, string>>;
        expect(states[5]?.d).toBe("⊤");
        expect(states[5]?.e).toBe("⊥");
        expect(states[6]?.e).toBe("⊤");
        expect(states[2]?.c).toBe("5");
    });
});
