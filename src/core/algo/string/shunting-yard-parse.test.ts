/**
 * shunting-yard-parse.test.ts – Minimum viable test.
 */

import { describe, expect, it } from "vitest";
import mod from "./shunting-yard-parse";

describe("Shunting-Yard", () => {
    it("yields at least one frame", () => {
        const g = mod.run(mod.defaultInput);
        const f = g.next();
        expect(f.done).toBe(false);
        expect(Array.isArray((f.value as unknown as { entities: unknown }).entities)).toBe(true);
    });

    it("produces hand-checked RPN for precedence, parentheses, and multi-digit numbers", () => {
        const rpn = (expr: string): string => {
            const frames = [...mod.run({ expr })];
            return String(frames[frames.length - 1]?.meta["rpn"] ?? "");
        };
        expect(rpn("3+4*2")).toBe("3 4 2 * +");
        expect(rpn("(3+4)*2")).toBe("3 4 + 2 *");
        expect(rpn("12+3")).toBe("12 3 +");
        expect(rpn("3*4-2")).toBe("3 4 * 2 -");
    });

    it("parses unary minus into an evaluable RPN", () => {
        const evaluate = (rpn: string): number => {
            const stack: number[] = [];
            for (const token of rpn.split(" ")) {
                if (/^\d+$/.test(token)) stack.push(Number(token));
                else {
                    const b = stack.pop() as number;
                    const a = stack.pop() as number;
                    stack.push(
                        token === "+"
                            ? a + b
                            : token === "-"
                              ? a - b
                              : token === "*"
                                ? a * b
                                : a / b,
                    );
                }
            }
            return stack.pop() as number;
        };
        const rpn = (expr: string): string => {
            const frames = [...mod.run({ expr })];
            return String(frames[frames.length - 1]?.meta["rpn"] ?? "");
        };
        expect(evaluate(rpn("-3+4"))).toBe(1);
        expect(evaluate(rpn("2*-3+1"))).toBe(-5);
        expect(evaluate(rpn("-(2+3)*2"))).toBe(-10);
        expect(evaluate(rpn("3--2"))).toBe(5);
    });

    it("finishes and the generator terminates cleanly", () => {
        const g = mod.run(mod.defaultInput);
        let n = 0;
        for (const fr of g) {
            expect(fr.entities.length).toBeGreaterThan(0);
            n += 1;
        }
        expect(n).toBeGreaterThan(0);
    });
});
