/**
 * copy-propagation.test.ts - Semantic equivalence oracle, copy validity,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./copy-propagation";
import type { VisualFrame } from "@/types";

interface Stmt {
    dst: string;
    src?: string;
    expr?: string;
}

const input = mod.defaultInput as { statements: Stmt[] };
const statements = input.statements;

function framesOf(value: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(value)];
}

/** A tiny recursive-descent evaluator for + - * / over identifiers. */
function evaluate(expr: string, env: Map<string, number>): number {
    const tokens = expr.match(/[A-Za-z_][A-Za-z0-9_]*|\d+|[+\-*/()]/g) ?? [];
    let position = 0;
    const peek = (): string | undefined => tokens[position];
    const parseFactor = (): number => {
        const token = peek();
        if (token === "(") {
            position += 1;
            const value = parseSum();
            position += 1;
            return value;
        }
        position += 1;
        if (token === undefined) return 0;
        if (/^\d+$/.test(token)) return Number(token);
        return env.get(token) ?? 0;
    };
    const parseProduct = (): number => {
        let value = parseFactor();
        while (peek() === "*" || peek() === "/") {
            const op = peek();
            position += 1;
            const rhs = parseFactor();
            value = op === "*" ? value * rhs : rhs === 0 ? 0 : value / rhs;
        }
        return value;
    };
    const parseSum = (): number => {
        let value = parseProduct();
        while (peek() === "+" || peek() === "-") {
            const op = peek();
            position += 1;
            const rhs = parseProduct();
            value = op === "+" ? value + rhs : value - rhs;
        }
        return value;
    };
    return parseSum();
}

function runProgram(program: Stmt[], env: Map<string, number>): Map<string, number> {
    const state = new Map(env);
    for (const stmt of program) {
        state.set(stmt.dst, stmt.src !== undefined ? state.get(stmt.src) ?? 0 : evaluate(stmt.expr ?? "0", state));
    }
    return state;
}

/** Deterministic pseudo-random environments over every name the program uses. */
function environments(): Map<string, number>[] {
    const names = new Set<string>();
    for (const stmt of statements) {
        names.add(stmt.dst);
        if (stmt.src) names.add(stmt.src);
        for (const token of (stmt.expr ?? "").match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? []) names.add(token);
    }
    let seed = 12345;
    const next = (): number => {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        return 1 + (seed % 9);
    };
    return Array.from({ length: 8 }, () => new Map([...names].map((name) => [name, next()])));
}

function rewrittenProgram(frames: VisualFrame[]): Stmt[] {
    return (frames.at(-1)?.meta["rewritten"] as unknown as Stmt[]) ?? [];
}

describe("Copy propagation", () => {
    it("preserves the final values of the original program", () => {
        const optimized = rewrittenProgram(framesOf());
        expect(optimized.length).toBe(statements.length);
        for (const env of environments()) {
            const before = runProgram(statements, env);
            const after = runProgram(optimized, env);
            for (const name of before.keys()) {
                expect(after.get(name)).toBe(before.get(name));
            }
        }
    });

    it("only reports pairs that hold equal values at that point", () => {
        for (const env of environments()) {
            for (const frame of framesOf()) {
                const current = Number(frame.meta["current"]);
                if (current < 0) continue;
                const beforeStatement = frame.codeLineNumber === 2 || frame.codeLineNumber === 3;
                const prefix = runProgram(statements.slice(0, beforeStatement ? current : current + 1), env);
                for (const pair of frame.meta["copies"] as string[]) {
                    const [left, right] = pair.split("=");
                    expect(prefix.get(left as string)).toBe(prefix.get(right as string));
                }
                const values = (frame.meta["copies"] as string[]).map((pair) => pair.split("=")[1]);
                for (const pair of frame.meta["copies"] as string[]) {
                    expect(values).not.toContain(pair.split("=")[0]);
                }
            }
        }
    });

    it("rewrites the default program as expected and empties the copy set", () => {
        const frames = framesOf();
        const optimized = rewrittenProgram(frames);
        expect(optimized.map((stmt) => `${stmt.dst}=${stmt.src ?? stmt.expr}`)).toEqual([
            "a=b",
            "c=b + 1",
            "d=c",
            "b=7",
            "e=a + c",
            "c=b * 2",
            "f=e + c",
        ]);
        expect(frames.at(-1)?.meta["finalCopies"]).toEqual([]);
    });

    it("emits well-formed grid frames covering every pseudocode line", () => {
        const frames = framesOf();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        for (const [index, frame] of frames.entries()) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(statements.length + (frame.meta["copies"] as string[]).length);
            expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber as number);
        }
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
