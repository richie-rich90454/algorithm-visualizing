/** instruction-selection-tree-tiling.test.ts - Minimum tiling cost against exhaustive enumeration. */
import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./instruction-selection-tree-tiling";

interface TreeSpec { kind: string; children?: TreeSpec[] }
interface TreeNode { id: string; kind: string; children: TreeNode[] }
interface Pattern { kind: string; children?: Pattern[] }
interface Rule { name: string; cost: number; pattern: Pattern }
type Input = { tree: TreeSpec; rules: Rule[] };

function build(spec: TreeSpec, out: TreeNode[]): TreeNode {
    const node: TreeNode = { id: `n${out.length}`, kind: spec.kind, children: [] };
    out.push(node);
    node.children = (spec.children ?? []).map((child) => build(child, out));
    return node;
}

function matches(pattern: Pattern, node: TreeNode): boolean {
    if (pattern.kind === "any") return true;
    if (pattern.kind !== node.kind) return false;
    const pc = pattern.children ?? [];
    if (pc.length !== node.children.length) return false;
    return pc.every((p, i) => {
        const child = node.children[i];
        return child ? matches(p, child) : false;
    });
}

/** Enumerate every tiling cost of a subtree (memoized sets, no minimization). */
function allCosts(node: TreeNode, rules: Rule[], memo: Map<string, Set<number>>): Set<number> {
    const cached = memo.get(node.id);
    if (cached) return cached;
    const out = new Set<number>();
    for (const rule of rules) {
        if (!matches(rule.pattern, node)) continue;
        let sums = new Set<number>([rule.cost]);
        const pc = rule.pattern.children ?? [];
        node.children.forEach((child, i) => {
            const p = pc[i];
            const options = p && p.kind !== "any" ? new Set([0]) : allCosts(child, rules, memo);
            const next = new Set<number>();
            for (const s of sums) for (const o of options) next.add(s + o);
            sums = next;
        });
        for (const s of sums) out.add(s);
    }
    memo.set(node.id, out);
    return out;
}

function oracle(input: Input): number {
    const flat: TreeNode[] = [];
    const root = build(input.tree, flat);
    const costs = allCosts(root, input.rules, new Map());
    return Math.min(...costs);
}

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    fs.forEach((f, i) => {
        expect(f.stepNumber).toBe(i);
        expect(f.layout).toBe("tree");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber ?? 0).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(f.meta).toBeDefined();
    });
}

describe("Instruction selection tree tiling", () => {
    it("matches exhaustive tiling enumeration", () => {
        const cases: Input[] = [
            mod.defaultInput as Input,
            {
                tree: { kind: "add", children: [{ kind: "leaf" }, { kind: "add", children: [{ kind: "leaf" }, { kind: "leaf" }] }] },
                rules: [
                    { name: "LOAD", cost: 1, pattern: { kind: "leaf" } },
                    { name: "ADD", cost: 2, pattern: { kind: "add", children: [{ kind: "any" }, { kind: "any" }] } },
                    { name: "ADD3", cost: 2, pattern: { kind: "add", children: [{ kind: "leaf" }, { kind: "add", children: [{ kind: "leaf" }, { kind: "leaf" }] }] } },
                ],
            },
            {
                tree: { kind: "mul", children: [{ kind: "leaf" }, { kind: "leaf" }] },
                rules: [
                    { name: "LOAD", cost: 1, pattern: { kind: "leaf" } },
                    { name: "MUL", cost: 5, pattern: { kind: "mul", children: [{ kind: "any" }, { kind: "any" }] } },
                    { name: "MUL2", cost: 3, pattern: { kind: "mul", children: [{ kind: "leaf" }, { kind: "leaf" }] } },
                ],
            },
        ];
        for (const input of cases) {
            const fs = frames(input);
            shapes(fs);
            expect(fs[fs.length - 1]?.meta["cost"]).toBe(oracle(input));
        }
    });

    it("covers every node with the reconstructed tiling", () => {
        const fs = frames(mod.defaultInput);
        const final = fs[fs.length - 1];
        expect(final?.meta["covered"]).toBe(final?.entities.length);
        expect(final?.meta["cost"]).toBe(3);
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set(frames(mod.defaultInput).map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode ?? []).length; line += 1) {
            expect(lines.has(line)).toBe(true);
        }
    });

    it("is deterministic and terminates cleanly", () => {
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
        const g = mod.run(mod.defaultInput);
        for (const _f of g) { /* drain */ }
        expect(g.next().done).toBe(true);
    });
});
