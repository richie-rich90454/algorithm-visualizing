/**
 * tree-unification.test.ts - Independent unifier oracle, occurs check,
 * mismatch handling, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./tree-unification";

type Parents = Record<string, string | null>;

type Term =
    | { kind: "var"; name: string }
    | { kind: "fun"; symbol: string; children: Term[] };

const variable = (name: string): Term => ({ kind: "var", name });
const constant = (symbol: string): Term => ({ kind: "fun", symbol, children: [] });
const fun = (symbol: string, children: Term[]): Term => ({ kind: "fun", symbol, children });

function toTree(term: Term, side: string): { ids: string[]; parentMap: Parents; labels: Record<string, string> } {
    const ids: string[] = [];
    const parentMap: Parents = {};
    const labels: Record<string, string> = {};
    let counter = 0;
    const go = (node: Term, parent: string | null): string => {
        const id = `${side}${counter}`;
        counter += 1;
        ids.push(id);
        parentMap[id] = parent;
        labels[id] = node.kind === "var" ? node.name : node.symbol;
        if (node.kind === "fun") {
            for (const child of node.children) go(child, id);
        }
        return id;
    };
    go(term, null);
    return { ids, parentMap, labels };
}

/** Independent unifier using immutable terms and a substitution map. */
function unify(first: Term, second: Term): Map<string, Term> | null {
    const subst = new Map<string, Term>();
    const deref = (term: Term): Term => {
        let current = term;
        const seen = new Set<string>();
        while (current.kind === "var" && subst.has(current.name) && !seen.has(current.name)) {
            seen.add(current.name);
            current = subst.get(current.name) as Term;
        }
        return current;
    };
    const occurs = (name: string, term: Term): boolean => {
        const current = deref(term);
        if (current.kind === "var") return current.name === name;
        return current.children.some((child) => occurs(name, child));
    };
    const stack: Array<[Term, Term]> = [[first, second]];
    while (stack.length > 0) {
        const [rawA, rawB] = stack.pop() as [Term, Term];
        const a = deref(rawA);
        const b = deref(rawB);
        if (a.kind === "var" && b.kind === "var" && a.name === b.name) continue;
        if (a.kind === "var") {
            if (occurs(a.name, b)) return null;
            subst.set(a.name, b);
            continue;
        }
        if (b.kind === "var") {
            if (occurs(b.name, a)) return null;
            subst.set(b.name, a);
            continue;
        }
        if (a.symbol !== b.symbol || a.children.length !== b.children.length) return null;
        for (let i = 0; i < a.children.length; i += 1) {
            stack.push([a.children[i] as Term, b.children[i] as Term]);
        }
    }
    return subst;
}

function apply(term: Term, subst: Map<string, Term>): Term {
    if (term.kind === "var") {
        const bound = subst.get(term.name);
        return bound ? apply(bound, subst) : term;
    }
    return { kind: "fun", symbol: term.symbol, children: term.children.map((c) => apply(c, subst)) };
}

function canonical(term: Term): string {
    if (term.kind === "var") return term.name;
    if (term.children.length === 0) return term.symbol;
    return `${term.symbol}(${term.children.map(canonical).join(",")})`;
}

/** Rename unbound variables by first appearance so equivalent MGUs compare equal. */
function normalize(text: string): string {
    const names = new Map<string, string>();
    return text.replace(/\?[A-Za-z0-9_]+/g, (match) => {
        if (!names.has(match)) names.set(match, `?v${names.size}`);
        return names.get(match) as string;
    });
}

function checkFrames(frames: VisualFrame[], allLines = false): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    if (allLines) {
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    }
}

describe("First-Order Tree Unification", () => {
    it("unifies the default terms and reports a most general unifier", () => {
        const input = mod.defaultInput as {
            left: ReturnType<typeof toTree>;
            right: ReturnType<typeof toTree>;
        };
        const frames = [...mod.run(input)];
        checkFrames(frames, true);
        const final = frames[frames.length - 1] as VisualFrame;
        expect(final.meta["success"]).toBe(true);
        expect(normalize(String(final.meta["unified"]))).toBe("f(a,g(a),h(a))");
    });

    it("detects the occurs check and symbol mismatches", () => {
        const occursInput = {
            left: toTree(variable("?x"), "l"),
            right: toTree(fun("f", [variable("?x")]), "r"),
        };
        const occursFrames = [...mod.run(occursInput)];
        checkFrames(occursFrames);
        expect(occursFrames[occursFrames.length - 1]?.meta["success"]).toBe(false);

        const mismatchInput = {
            left: toTree(fun("f", [constant("a")]), "l"),
            right: toTree(fun("f", [constant("b")]), "r"),
        };
        const mismatchFrames = [...mod.run(mismatchInput)];
        checkFrames(mismatchFrames);
        expect(mismatchFrames[mismatchFrames.length - 1]?.meta["success"]).toBe(false);
    });

    it("agrees with the independent unifier on random term pairs", () => {
        let seed = 113;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed / 0x7fffffff;
        };
        const variables = ["?x", "?y", "?z"];
        const randomTerm = (depth: number): Term => {
            if (depth <= 0 || rand() < 0.45) {
                return rand() < 0.5
                    ? variable(variables[Math.floor(rand() * variables.length)] as string)
                    : constant(rand() < 0.5 ? "a" : "b");
            }
            const symbol = rand() < 0.5 ? "f" : "g";
            const arity = symbol === "f" ? 1 : 2;
            return fun(symbol, Array.from({ length: arity }, () => randomTerm(depth - 1)));
        };
        for (let trial = 0; trial < 40; trial += 1) {
            const first = randomTerm(2);
            const second = randomTerm(2);
            const frames = [
                ...mod.run({ left: toTree(first, "l"), right: toTree(second, "r") }),
            ];
            checkFrames(frames);
            const expected = unify(first, second);
            const final = frames[frames.length - 1] as VisualFrame;
            expect(final.meta["success"]).toBe(expected !== null);
            if (expected !== null) {
                expect(normalize(String(final.meta["unified"]))).toBe(
                    normalize(canonical(apply(first, expected))),
                );
            }
        }
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
