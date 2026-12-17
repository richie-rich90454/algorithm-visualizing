/**
 * semantic-tableau.test.ts – Independent truth-table oracle over generated ASTs.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./semantic-tableau";

type Ast =
    | { k: "var"; name: string }
    | { k: "not"; child: Ast }
    | { k: "and" | "or" | "implies"; left: Ast; right: Ast };

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function toText(ast: Ast): string {
    switch (ast.k) {
        case "var":
            return ast.name;
        case "not":
            return `!(${toText(ast.child)})`;
        case "and":
            return `(${toText(ast.left)} & ${toText(ast.right)})`;
        case "or":
            return `(${toText(ast.left)} | ${toText(ast.right)})`;
        case "implies":
            return `(${toText(ast.left)} -> ${toText(ast.right)})`;
    }
}

function evaluate(ast: Ast, env: Map<string, boolean>): boolean {
    switch (ast.k) {
        case "var":
            return env.get(ast.name) ?? false;
        case "not":
            return !evaluate(ast.child, env);
        case "and":
            return evaluate(ast.left, env) && evaluate(ast.right, env);
        case "or":
            return evaluate(ast.left, env) || evaluate(ast.right, env);
        case "implies":
            return !evaluate(ast.left, env) || evaluate(ast.right, env);
    }
}

function variables(ast: Ast, into: Set<string> = new Set()): Set<string> {
    if (ast.k === "var") into.add(ast.name);
    else if (ast.k === "not") variables(ast.child, into);
    else {
        variables(ast.left, into);
        variables(ast.right, into);
    }
    return into;
}

function bruteForce(ast: Ast): { sat: boolean; model: Map<string, boolean> | null } {
    const vars = [...variables(ast)].sort();
    for (let mask = 0; mask < 1 << vars.length; mask += 1) {
        const env = new Map<string, boolean>();
        vars.forEach((name, i) => env.set(name, (mask & (1 << i)) !== 0));
        if (evaluate(ast, env)) return { sat: true, model: env };
    }
    return { sat: false, model: null };
}

function parseModel(text: string): Map<string, boolean> {
    const env = new Map<string, boolean>();
    if (text.length === 0) return env;
    for (const part of text.split(",")) {
        const [name, value] = part.split("=");
        env.set(name as string, value === "T");
    }
    return env;
}

function checkFrames(frames: VisualFrame[], requireAllLines = false): void {
    expect(frames.length).toBeGreaterThan(0);
    const referenced = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.layout).toBe("tree");
        expect(frame.edges).toBeInstanceOf(Array);
        expect(frame.meta).toBeTypeOf("object");
        expect(frame.entities.length).toBeGreaterThan(0);
        for (const entity of frame.entities) expect(entity.type).toBe("node");
        referenced.add(frame.codeLineNumber as number);
    });
    if (requireAllLines) {
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    }
}

describe("Semantic Tableau", () => {
    it("emits a valid model on the default", () => {
        const frames = collect(mod.defaultInput);
        checkFrames(frames, true);
        const last = frames[frames.length - 1] as VisualFrame;
        expect(last.meta.satisfiable).toBe(true);
        const fake: Ast = {
            k: "and",
            left: { k: "or", left: { k: "var", name: "p" }, right: { k: "var", name: "q" } },
            right: {
                k: "or",
                left: { k: "not", child: { k: "var", name: "p" } },
                right: { k: "var", name: "r" },
            },
        };
        expect(evaluate(fake, parseModel(String(last.meta.model)))).toBe(true);
    });

    it("matches brute force on generated formulas", () => {
        let seed = 424242;
        const next = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        const generate = (depth: number): Ast => {
            if (depth === 0) {
                return { k: "var", name: ["p", "q", "r"][next() % 3] as string };
            }
            if (next() % 4 === 0) return { k: "not", child: generate(depth - 1) };
            const op = ["and", "or", "implies"][next() % 3] as "and" | "or" | "implies";
            return { k: op, left: generate(depth - 1), right: generate(depth - 1) };
        };
        for (let trial = 0; trial < 120; trial += 1) {
            const ast = generate(1 + (next() % 3));
            const frames = collect({ formula: toText(ast) });
            checkFrames(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            const oracle = bruteForce(ast);
            expect(last.meta.satisfiable).toBe(oracle.sat);
            if (oracle.sat) {
                expect(evaluate(ast, parseModel(String(last.meta.model)))).toBe(true);
            }
        }
    });

    it("closes a contradictory formula", () => {
        const frames = collect({ formula: "p & !p" });
        checkFrames(frames);
        const last = frames[frames.length - 1] as VisualFrame;
        expect(last.meta.satisfiable).toBe(false);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect(mod.defaultInput))).toBe(
            JSON.stringify(collect(mod.defaultInput)),
        );
    });
});
