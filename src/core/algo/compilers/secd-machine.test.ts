/** secd-machine.test.ts - Independent lambda evaluator, errors, budget, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./secd-machine";
import type { VisualFrame } from "@/types";

type T =
    | { t: "num"; v: number }
    | { t: "var"; n: string }
    | { t: "lam"; p: string; b: T }
    | { t: "app"; f: T; a: T };

type V = { k: "num"; v: number } | { k: "clo"; p: string; b: T; e: Env };
type Env = Array<[string, V]>;

/** Independent tokenizer and recursive-descent parser for the same surface syntax. */
function parse(source: string): T {
    const tokens = source.match(/\d+|[A-Za-z_][A-Za-z0-9_]*|\\|λ|[().]/g) ?? [];
    let i = 0;
    const expr = (): T => {
        if (tokens[i] === "\\" || tokens[i] === "λ") {
            i += 1;
            const p = tokens[i++] ?? "x";
            if (tokens[i] === ".") i += 1;
            return { t: "lam", p, b: expr() };
        }
        return app();
    };
    const atom = (): T => {
        const token = tokens[i++] ?? "?";
        if (token === "(") {
            const inner = expr();
            if (tokens[i] === ")") i += 1;
            return inner;
        }
        if (/^\d+$/.test(token)) return { t: "num", v: Number(token) };
        return { t: "var", n: token };
    };
    const app = (): T => {
        let result = atom();
        while (i < tokens.length && tokens[i] !== ")" && tokens[i] !== ".") {
            if (tokens[i] === "\\" || tokens[i] === "λ") break;
            result = { t: "app", f: result, a: atom() };
        }
        return result;
    };
    return expr();
}

/** Independent call-by-value evaluator with an environment list. */
function evaluate(term: T, env: Env): V {
    if (term.t === "num") return { k: "num", v: term.v };
    if (term.t === "var") {
        for (let i = env.length - 1; i >= 0; i -= 1) {
            if ((env[i] as [string, V])[0] === term.n) return (env[i] as [string, V])[1];
        }
        throw new Error("unbound");
    }
    if (term.t === "lam") return { k: "clo", p: term.p, b: term.b, e: env };
    const fn = evaluate(term.f, env);
    const arg = evaluate(term.a, env);
    if (fn.k !== "clo") throw new Error("not a function");
    return evaluate(fn.b, [...fn.e, [fn.p, arg]]);
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function resultOf(source: string): string {
    return drain({ expression: source, maxSteps: 200 }).at(-1)!.meta["result"] as string;
}

function errorOf(source: string): string {
    return drain({ expression: source, maxSteps: 200 }).at(-1)!.meta["error"] as string;
}

function checkFrames(input: unknown): void {
    const frames = drain(input);
    expect(frames.length).toBeGreaterThan(1);
    const lines = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber as number).toBeLessThan(lines);
        const ids = frame.entities.map((e) => e.id);
        expect(new Set(ids).size).toBe(ids.length);
        for (const entity of frame.entities) {
            expect(entity.type).toBe("cell");
            expect(entity.metadata["row"]).toBeTypeOf("number");
        }
    });
}

describe("SECD Machine", () => {
    it("evaluates the default expression to 1", () => {
        const input = mod.defaultInput as { expression: string; maxSteps: number };
        checkFrames(input);
        expect(resultOf(input.expression)).toBe("1");
    });

    it("agrees with the independent evaluator on numeric results", () => {
        const sources = [
            "((\\x.\\y.x) 1) 2",
            "((\\x.\\y.y) 1) 2",
            "(\\x.x) 5",
            "((\\f.\\x.f x) (\\y.y)) 4",
            "((\\x.\\y.x y) (\\z.z)) 7",
            "((\\f.f f) (\\x.x)) 3",
        ];
        for (const source of sources) {
            const expected = evaluate(parse(source), []);
            expect(expected.k, source).toBe("num");
            expect(resultOf(source), source).toBe(String((expected as { k: "num"; v: number }).v));
        }
    });

    it("reports errors without throwing", () => {
        for (const source of ["z", "(\\x.x) 3 4"]) {
            expect(() => drain({ expression: source, maxSteps: 200 })).not.toThrow();
            expect(errorOf(source).length, source).toBeGreaterThan(0);
        }
    });

    it("stops a non-terminating term at the step budget", () => {
        const frames = drain({ expression: "(\\x.x x) (\\x.x x)", maxSteps: 40 });
        expect(frames.length).toBeLessThan(400);
        expect(frames.at(-1)!.meta["halted"]).toBe(false);
        expect(String(frames.at(-1)!.meta["error"])).toContain("budget");
    });

    it("references every pseudocode line on the default input", () => {
        const used = new Set(drain(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line), `line ${line}`).toBe(true);
        }
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain(mod.defaultInput))).toBe(
            JSON.stringify(drain(mod.defaultInput)),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
