/**
 * defunctionalization.test.ts - Independent substitution oracle, agreement of
 * both evaluators, dispatcher totality, divergence guard, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./defunctionalization";

type Term =
    | { kind: "lam"; param: string; body: Term }
    | { kind: "app"; fn: Term; arg: Term }
    | { kind: "var"; name: string }
    | { kind: "int"; value: number };

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function mentions(term: Term, name: string): boolean {
    if (term.kind === "var") return term.name === name;
    if (term.kind === "int") return false;
    if (term.kind === "app") return mentions(term.fn, name) || mentions(term.arg, name);
    return term.param === name ? false : mentions(term.body, name);
}

function substitute(value: Term, name: string, body: Term): Term {
    if (body.kind === "var") return body.name === name ? value : body;
    if (body.kind === "int") return body;
    if (body.kind === "app") {
        return { kind: "app", fn: substitute(value, name, body.fn), arg: substitute(value, name, body.arg) };
    }
    if (body.param === name) return body;
    if (mentions(value, body.param)) {
        const fresh = `${body.param}'`;
        const renamed: Term = {
            kind: "lam",
            param: fresh,
            body: substitute({ kind: "var", name: fresh }, body.param, body.body),
        };
        return substitute(value, name, renamed);
    }
    return { kind: "lam", param: body.param, body: substitute(value, name, body.body) };
}

/** Normal-order substitution oracle: reduce the term to a value term. */
function normalizeTerm(term: Term, depth = 0): Term {
    if (depth > 200) return { kind: "int", value: Number.NaN };
    if (term.kind !== "app") return term;
    const fn = normalizeTerm(term.fn, depth + 1);
    if (fn.kind !== "lam") return fn;
    return normalizeTerm(substitute(term.arg, fn.param, fn.body), depth + 1);
}

function oracle(term: Term): number {
    const result = normalizeTerm(term);
    return result.kind === "int" ? result.value : Number.NaN;
}

function lam(param: string, body: Term): Term {
    return { kind: "lam", param, body };
}
function app(fn: Term, arg: Term): Term {
    return { kind: "app", fn, arg };
}
function int(value: number): Term {
    return { kind: "int", value };
}
function variable(name: string): Term {
    return { kind: "var", name };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    const constructors = (frames[0]!.meta["constructors"] as string[]).length;
    const applies = (frames[0]!.meta["applyLog"] as string[]).length;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(constructors + applies + 1);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Defunctionalization", () => {
    const programs: Term[] = [
        (mod.defaultInput as { program: Term }).program,
        app(lam("x", app(lam("y", variable("x")), int(5))), int(7)),
        app(lam("f", app(variable("f"), int(2))), lam("x", variable("x"))),
    ];

    it("agrees with the substitution oracle and with itself", () => {
        for (const program of programs) {
            const frames = collect({ program });
            checkFrames(frames);
            const last = frames.at(-1)!;
            const expected = oracle(program);
            expect(last.meta["higherOrderValue"]).toBe(String(expected));
            expect(last.meta["defunctionalizedValue"]).toBe(String(expected));
            expect(last.meta["equal"]).toBe(true);
        }
    });

    it("only dispatches on tags that name a constructor", () => {
        const frames = collect({ program: programs[1] });
        const last = frames.at(-1)!;
        const constructors = (last.meta["constructors"] as string[]).map((entry) => entry.split("(")[0]);
        const tags = (last.meta["applyLog"] as string[]).map((entry) => entry.split("(")[0]);
        expect(tags.length).toBeGreaterThan(0);
        for (const tag of tags) expect(constructors).toContain(tag);
    });

    it("guards a diverging program with the step budget", () => {
        const omega = app(lam("x", app(variable("x"), variable("x"))), lam("x", app(variable("x"), variable("x"))));
        const frames = collect({ program: omega });
        expect(frames.length).toBeGreaterThan(2);
        expect(frames.at(-1)!.meta["diverged"]).toBe(true);
    });

    it("falls back to the default program for malformed input", () => {
        for (const bad of [null, 42, { program: { kind: "app", fn: 1 } }, { program: { kind: "wat" } }]) {
            const frames = collect(bad);
            expect(frames.at(-1)!.meta["equal"]).toBe(true);
            expect(frames.at(-1)!.meta["higherOrderValue"]).toBe("3");
        }
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect(mod.defaultInput))).toBe(JSON.stringify(collect(mod.defaultInput)));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
