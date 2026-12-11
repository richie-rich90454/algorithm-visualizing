/**
 * tree-anti-unification.test.ts - Independent LGG oracle, one-way matching
 * property, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./tree-anti-unification";

type Parents = Record<string, string | null>;

type Term =
    | { kind: "var"; name: string }
    | { kind: "fun"; symbol: string; children: Term[] };

const variable = (name: string): Term => ({ kind: "var", name });
const constant = (symbol: string): Term => ({ kind: "fun", symbol, children: [] });
const fun = (symbol: string, children: Term[]): Term => ({ kind: "fun", symbol, children });

function canonical(term: Term): string {
    if (term.kind === "var") return term.name;
    if (term.children.length === 0) return term.symbol;
    return `${term.symbol}(${term.children.map(canonical).join(",")})`;
}

/** Independent Plotkin LGG with a memo keyed by the canonical pair. */
function lggOracle(first: Term, second: Term, memo = new Map<string, Term>()): Term {
    if (
        first.kind === "fun" &&
        second.kind === "fun" &&
        first.symbol === second.symbol &&
        first.children.length === second.children.length
    ) {
        return {
            kind: "fun",
            symbol: first.symbol,
            children: first.children.map((child, index) =>
                lggOracle(child, second.children[index] as Term, memo),
            ),
        };
    }
    const key = [canonical(first), canonical(second)].sort().join("||");
    if (!memo.has(key)) memo.set(key, variable(`?v${memo.size}`));
    return memo.get(key) as Term;
}

/** One-way matching: bind pattern variables to target subterms consistently. */
function matches(pattern: Term, target: Term, subst: Map<string, Term>): boolean {
    if (pattern.kind === "var") {
        const bound = subst.get(pattern.name);
        if (bound) return canonical(bound) === canonical(target);
        subst.set(pattern.name, target);
        return true;
    }
    if (target.kind !== "fun") return false;
    if (target.symbol !== pattern.symbol || target.children.length !== pattern.children.length) {
        return false;
    }
    return pattern.children.every((child, index) =>
        matches(child, target.children[index] as Term, subst),
    );
}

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
        if (node.kind === "fun") for (const child of node.children) go(child, id);
        return id;
    };
    go(term, null);
    return { ids, parentMap, labels };
}

function normalize(text: string): string {
    const names = new Map<string, string>();
    return text.replace(/\?[A-Za-z0-9_]+/g, (match) => {
        if (!names.has(match)) names.set(match, `?v${names.size}`);
        return names.get(match) as string;
    });
}

/** Parse the module's canonical term text back into a Term. */
function parse(text: string): Term {
    let index = 0;
    const parseTerm = (): Term => {
        let name = "";
        while (index < text.length && /[A-Za-z0-9_?]/.test(text[index] as string)) {
            name += text[index] as string;
            index += 1;
        }
        if (text[index] === "(") {
            index += 1;
            const children: Term[] = [];
            if (text[index] !== ")") {
                children.push(parseTerm());
                while (text[index] === ",") {
                    index += 1;
                    children.push(parseTerm());
                }
            }
            index += 1;
            return fun(name, children);
        }
        return name.startsWith("?") ? variable(name) : constant(name);
    };
    return parseTerm();
}

function checkFrames(frames: VisualFrame[], allLines = false): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId), `missing source ${edge.sourceId}`).toBe(true);
            expect(ids.has(edge.targetId), `missing target ${edge.targetId}`).toBe(true);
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

describe("Tree Anti-Unification", () => {
    it("computes the least general generalization of the default terms", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames, true);
        const final = frames[frames.length - 1] as VisualFrame;
        expect(normalize(String(final.meta["generalization"]))).toBe("f(g(?v0),h(b),g(?v0))");
        expect(final.meta["variables"]).toBe(1);
    });

    it("generalizes both inputs and agrees with the oracle on random terms", () => {
        let seed = 149;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed / 0x7fffffff;
        };
        const randomTerm = (depth: number): Term => {
            if (depth <= 0 || rand() < 0.45) {
                return rand() < 0.5
                    ? variable(`?${["x", "y"][Math.floor(rand() * 2)]}`)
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
            const final = frames[frames.length - 1] as VisualFrame;
            const reported = String(final.meta["generalization"]);
            const oracle = canonical(lggOracle(first, second));
            expect(normalize(reported)).toBe(normalize(oracle));

            // The reported generalization must specialize to both inputs.
            const parsed = parse(reported);
            expect(matches(parsed, first, new Map())).toBe(true);
            expect(matches(parsed, second, new Map())).toBe(true);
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
