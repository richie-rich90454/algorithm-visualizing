/**
 * tree-transducer.test.ts - Correctness, frame shape, and termination checks.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-transducer";
import type { VisualFrame } from "@/types";

interface Rule {
    state: string;
    label: string;
    output: string;
    childStates: string[];
}

interface TreeSpec {
    parentMap: Record<string, string | null>;
    ids: string[];
    labels: Record<string, string>;
}

/** Independent recursive interpretation of the rules. */
function interpret(tree: TreeSpec, rules: Rule[], startState: string): string | null {
    const children = new Map<string, string[]>(tree.ids.map((id) => [id, []]));
    for (const id of tree.ids) {
        const parent = tree.parentMap[id];
        if (parent && tree.ids.includes(parent)) {
            children.get(parent)?.push(id);
        }
    }
    const root =
        tree.ids.find((id) => !tree.parentMap[id] || !tree.ids.includes(tree.parentMap[id] as string)) ??
        tree.ids[0];
    if (root === undefined) {
        return null;
    }
    const walk = (state: string, id: string): string | null => {
        const label = tree.labels[id] ?? "?";
        const rule = rules.find((candidate) => candidate.state === state && candidate.label === label);
        if (!rule) {
            return null;
        }
        const results = (children.get(id) ?? []).map((child, index) =>
            walk(rule.childStates[index] ?? state, child),
        );
        if (rule.output === "") {
            return results[0] ?? null;
        }
        const valid = results.filter((value): value is string => value !== null);
        return valid.length > 0 ? `${rule.output}(${valid.join(", ")})` : rule.output;
    };
    return walk(startState, root);
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
}

const ARITY: Record<string, number> = { f: 2, g: 1, a: 0, b: 0 };
const STATES = ["q", "n"];

function makeRules(): Rule[] {
    const rules: Rule[] = [];
    for (const state of STATES) {
        for (const [label, arity] of Object.entries(ARITY)) {
            rules.push({
                state,
                label,
                output: `${label}${state}`,
                childStates: Array.from({ length: arity }, (_, i) =>
                    STATES[(state.length + label.length + i) % 2] as string,
                ),
            });
        }
    }
    const splice = rules.find((rule) => rule.state === "q" && rule.label === "g") as Rule;
    splice.output = "";
    splice.childStates = ["n"];
    return rules;
}

function randomTree(pick: (bound: number) => number): TreeSpec {
    const parentMap: Record<string, string | null> = {};
    const labels: Record<string, string> = {};
    const ids: string[] = [];
    const names = Object.keys(ARITY);
    const build = (parent: string | null, depth: number): void => {
        if (depth > 3 || ids.length >= 9) {
            return;
        }
        const id = `t${ids.length}`;
        const label = names[pick(names.length)] as string;
        ids.push(id);
        labels[id] = label;
        parentMap[id] = parent;
        for (let i = 0; i < (ARITY[label] as number); i += 1) {
            build(id, depth + 1);
        }
    };
    build(null, 0);
    return { parentMap, ids, labels };
}

describe("Tree Transducer", () => {
    it("normalizes the default expression to negation normal form", () => {
        const input = mod.defaultInput as { tree: TreeSpec; rules: Rule[]; startState: string };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const finalMeta = frames[frames.length - 1]?.meta;
        const expected = interpret(input.tree, input.rules, input.startState);
        expect(expected).toBe("and(¬p, or(q, r))");
        expect(finalMeta?.["outputExpression"]).toBe(expected);
    });

    it("matches the recursive interpreter on random trees and rules", () => {
        let seed = 71;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed;
        };
        const pick = (bound: number): number => Math.floor((rand() / 0x80000000) * bound);
        const rules = makeRules();
        for (let t = 0; t < 40; t += 1) {
            const tree = randomTree(pick);
            const frames = [...mod.run({ tree, rules, startState: "q" })];
            checkFrames(frames);
            const finalMeta = frames[frames.length - 1]?.meta;
            expect(finalMeta?.["outputExpression"] ?? null).toBe(interpret(tree, rules, "q"));
        }
    });

    it("is deterministic and terminates cleanly", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
