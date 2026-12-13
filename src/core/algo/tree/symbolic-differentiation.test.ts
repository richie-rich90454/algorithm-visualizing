import { describe, expect, it } from "vitest";
import symbolicDifferentiation from "./symbolic-differentiation";

type Expr =
    | { op: "const"; value: number }
    | { op: "var"; name: string }
    | { op: "add" | "sub" | "mul" | "div" | "pow"; a: Expr; b: Expr }
    | { op: "sin" | "cos" | "ln" | "exp"; a: Expr };

function evaluate(e: Expr, x: number): number {
    switch (e.op) {
        case "const":
            return e.value;
        case "var":
            return x;
        case "add":
            return evaluate(e.a, x) + evaluate(e.b, x);
        case "sub":
            return evaluate(e.a, x) - evaluate(e.b, x);
        case "mul":
            return evaluate(e.a, x) * evaluate(e.b, x);
        case "div":
            return evaluate(e.a, x) / evaluate(e.b, x);
        case "pow":
            return Math.pow(evaluate(e.a, x), evaluate(e.b, x));
        case "sin":
            return Math.sin(evaluate(e.a, x));
        case "cos":
            return Math.cos(evaluate(e.a, x));
        case "ln":
            return Math.log(evaluate(e.a, x));
        default:
            return Math.exp(evaluate(e.a, x));
    }
}

function collect(input: unknown = symbolicDifferentiation.defaultInput) {
    return [...symbolicDifferentiation.run(input)];
}

describe("SymbolicDifferentiation", () => {
    it("matches a central-difference estimate of the derivative", () => {
        const task = symbolicDifferentiation.defaultInput as { expr: Expr; x: number };
        const last = collect().at(-1)!;
        const x = task.x;
        const h = 1e-6;
        const numeric = (evaluate(task.expr, x + h) - evaluate(task.expr, x - h)) / (2 * h);
        expect(last.meta.value as number).toBeCloseTo(evaluate(task.expr, x), 5);
        expect(last.meta.derivativeValue as number).toBeCloseTo(numeric, 4);
    });

    it("agrees with the finite difference at several points", () => {
        const task = symbolicDifferentiation.defaultInput as { expr: Expr };
        for (const x of [0.4, -0.8, 2.1]) {
            const last = collect({ expr: task.expr, x }).at(-1)!;
            const h = 1e-6;
            const numeric = (evaluate(task.expr, x + h) - evaluate(task.expr, x - h)) / (2 * h);
            expect(last.meta.derivativeValue as number).toBeCloseTo(numeric, 4);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = symbolicDifferentiation.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            referenced.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lines.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeGreaterThan(1);
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
