import { describe, expect, it } from "vitest";
import hindleyMilner from "./hindley-milner-inference";

type Term =
    | { kind: "var"; name: string }
    | { kind: "lit"; value: number }
    | { kind: "bool"; value: boolean }
    | { kind: "lambda"; param: string; body: Term }
    | { kind: "app"; fn: Term; arg: Term }
    | { kind: "let"; name: string; value: Term; body: Term }
    | { kind: "if"; cond: Term; then: Term; else: Term }
    | { kind: "add"; left: Term; right: Term };

type Value = number | boolean | ((argument: Value) => Value);

/** Small interpreter used as a semantic oracle for inferred types. */
function evaluate(term: Term, env: Map<string, Value> = new Map()): Value {
    switch (term.kind) {
        case "var":
            return env.get(term.name) as Value;
        case "lit":
            return term.value;
        case "bool":
            return term.value;
        case "lambda":
            return (argument: Value) => evaluate(term.body, new Map(env).set(term.param, argument));
        case "app": {
            const fn = evaluate(term.fn, env) as (argument: Value) => Value;
            return fn(evaluate(term.arg, env));
        }
        case "let": {
            const bound = evaluate(term.value, env);
            return evaluate(term.body, new Map(env).set(term.name, bound));
        }
        case "if":
            return evaluate(term.cond, env) ? evaluate(term.then, env) : evaluate(term.else, env);
        default:
            return (evaluate(term.left, env) as number) + (evaluate(term.right, env) as number);
    }
}

function runTerm(term: Term) {
    return [...hindleyMilner.run({ term })];
}

const variable = (name: string): Term => ({ kind: "var", name });
const identity: Term = { kind: "lambda", param: "x", body: variable("x") };

describe("HindleyMilnerInference", () => {
    it("types the default term as int and the interpreter agrees", () => {
        const task = hindleyMilner.defaultInput as { term: Term };
        const last = runTerm(task.term).at(-1)!;
        expect(last.meta.status).toBe("ok");
        expect(last.meta.type).toBe("int");
        expect(typeof evaluate(task.term)).toBe("number");
    });

    it("instantiates a polymorphic identity at int and bool", () => {
        const atInt = runTerm({ kind: "app", fn: identity, arg: { kind: "lit", value: 5 } }).at(-1)!;
        const atBool = runTerm({ kind: "app", fn: identity, arg: { kind: "bool", value: true } }).at(-1)!;
        expect(atInt.meta.type).toBe("int");
        expect(atBool.meta.type).toBe("bool");
        expect(evaluate({ kind: "app", fn: identity, arg: { kind: "lit", value: 5 } })).toBe(5);
        expect(evaluate({ kind: "app", fn: identity, arg: { kind: "bool", value: true } })).toBe(true);
    });

    it("gives the identity function a single shared type variable", () => {
        const last = runTerm(identity).at(-1)!;
        expect(last.meta.type as string).toMatch(/^\(t(\d+) -> t\1\)$/);
    });

    it("reports the occurs check and unification failures", () => {
        const selfApplication: Term = {
            kind: "lambda",
            param: "x",
            body: { kind: "app", fn: variable("x"), arg: variable("x") },
        };
        const occurs = runTerm(selfApplication).at(-1)!;
        expect(occurs.meta.status).toBe("error");
        expect(occurs.meta.message as string).toContain("occurs");

        const badAddition: Term = {
            kind: "add",
            left: { kind: "lit", value: 1 },
            right: { kind: "bool", value: true },
        };
        const mismatch = runTerm(badAddition).at(-1)!;
        expect(mismatch.meta.status).toBe("error");
        expect(mismatch.meta.message as string).toContain("cannot unify");
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = runTerm((hindleyMilner.defaultInput as { term: Term }).term);
        const lines = hindleyMilner.pseudocode ?? [];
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
        const term = (hindleyMilner.defaultInput as { term: Term }).term;
        const first = runTerm(term);
        const second = runTerm(term);
        expect(first.length).toBeGreaterThan(1);
        expect(first.length).toBeLessThan(1000);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
