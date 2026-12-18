/**
 * forward-mode-automatic-differentiation.test.ts - Symbolic differentiation
 * oracle, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./forward-mode-automatic-differentiation";
import type { VisualFrame } from "@/types";

type Expr =
    | { op: "var" }
    | { op: "const"; value: number }
    | { op: "add" | "sub" | "mul"; left: Expr; right: Expr }
    | { op: "sin" | "cos" | "exp"; arg: Expr };

/** Plain recursive evaluation of an expression. */
function evaluate(expr: Expr, x: number): number {
    switch (expr.op) {
        case "var":
            return x;
        case "const":
            return expr.value;
        case "add":
            return evaluate(expr.left, x) + evaluate(expr.right, x);
        case "sub":
            return evaluate(expr.left, x) - evaluate(expr.right, x);
        case "mul":
            return evaluate(expr.left, x) * evaluate(expr.right, x);
        case "sin":
            return Math.sin(evaluate(expr.arg, x));
        case "cos":
            return Math.cos(evaluate(expr.arg, x));
        case "exp":
            return Math.exp(evaluate(expr.arg, x));
    }
}

/** Independent symbolic differentiation, then numeric evaluation. */
function symbolic(expr: Expr): Expr {
    switch (expr.op) {
        case "var":
            return { op: "const", value: 1 };
        case "const":
            return { op: "const", value: 0 };
        case "add":
            return { op: "add", left: symbolic(expr.left), right: symbolic(expr.right) };
        case "sub":
            return { op: "sub", left: symbolic(expr.left), right: symbolic(expr.right) };
        case "mul":
            return {
                op: "add",
                left: { op: "mul", left: symbolic(expr.left), right: expr.right },
                right: { op: "mul", left: expr.left, right: symbolic(expr.right) },
            };
        case "sin":
            return { op: "mul", left: { op: "cos", arg: expr.arg }, right: symbolic(expr.arg) };
        case "cos":
            return {
                op: "mul",
                left: {
                    op: "mul",
                    left: { op: "const", value: -1 },
                    right: { op: "sin", arg: expr.arg },
                },
                right: symbolic(expr.arg),
            };
        case "exp":
            return { op: "mul", left: { op: "exp", arg: expr.arg }, right: symbolic(expr.arg) };
    }
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    const nodeCount = Number(frames[0]?.meta["nodes"] ?? 0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.length).toBe(nodeCount);
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(frame.edges.length).toBe(nodeCount - 1);
        expect(frame.description.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

describe("ForwardModeAutomaticDifferentiation", () => {
    it("matches independently derived symbolic derivatives", () => {
        const cases: { expr: Expr; xs: number[] }[] = [
            {
                expr: {
                    op: "mul",
                    left: {
                        op: "add",
                        left: { op: "mul", left: { op: "var" }, right: { op: "var" } },
                        right: { op: "mul", left: { op: "const", value: 3 }, right: { op: "var" } },
                    },
                    right: { op: "sin", arg: { op: "var" } },
                },
                xs: [-2, -0.5, 0, 0.7, 1.5],
            },
            {
                expr: {
                    op: "mul",
                    left: { op: "sin", arg: { op: "exp", arg: { op: "var" } } },
                    right: { op: "cos", arg: { op: "var" } },
                },
                xs: [-1, 0, 0.3, 1.2],
            },
            {
                expr: {
                    op: "add",
                    left: {
                        op: "sub",
                        left: {
                            op: "mul",
                            left: { op: "mul", left: { op: "var" }, right: { op: "var" } },
                            right: { op: "var" },
                        },
                        right: { op: "mul", left: { op: "const", value: 2 }, right: { op: "var" } },
                    },
                    right: { op: "const", value: 5 },
                },
                xs: [-1.2, 0.4, 2],
            },
        ];
        for (const { expr, xs } of cases) {
            for (const x of xs) {
                const frames = [...mod.run({ expr, x })];
                checkFrames(frames);
                const finalMeta = frames[frames.length - 1]?.meta;
                expect(finalMeta?.["value"] as number).toBeCloseTo(evaluate(expr, x), 10);
                expect(finalMeta?.["derivative"] as number).toBeCloseTo(
                    evaluate(symbolic(expr), x),
                    8,
                );
            }
        }
    });

    it("falls back to the default expression on malformed input", () => {
        const frames = [...mod.run({ expr: { op: "nope" }, x: 2 })];
        checkFrames(frames);
        const finalMeta = frames[frames.length - 1]?.meta;
        expect(finalMeta?.["x"]).toBe(2);
        expect(Number.isFinite(finalMeta?.["derivative"] as number)).toBe(true);
    });

    it("is deterministic across repeated runs", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(first.length).toBe(second.length);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first[first.length - 1]?.meta["derivative"]).toBe(
            second[second.length - 1]?.meta["derivative"],
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
