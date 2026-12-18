import { describe, expect, it } from "vitest";
import subsetTreeKernel from "./subset-tree-kernel";

interface TreeSpec {
    parentMap: Record<string, string | null>;
    ids: string[];
    labels: Record<string, string>;
}

/** Enumerates every ancestor-closed subtree with multiplicity. */
function subsetMultiplicities(tree: TreeSpec): Map<string, number> {
    const children = new Map<string, string[]>(tree.ids.map((id) => [id, []]));
    let root = tree.ids[0]!;
    for (const id of tree.ids) {
        const parent = tree.parentMap[id] ?? null;
        if (parent) {
            children.get(parent)!.push(id);
        } else {
            root = id;
        }
    }
    const enumerate = (node: string): Map<string, number> => {
        let combos = new Map<string, number>([["", 1]]);
        for (const child of children.get(node) ?? []) {
            const representations = enumerate(child);
            const next = new Map<string, number>();
            for (const [prefix, count] of combos) {
                next.set(prefix, (next.get(prefix) ?? 0) + count);
                for (const [sub, subCount] of representations) {
                    const key = prefix === "" ? sub : `${prefix},${sub}`;
                    next.set(key, (next.get(key) ?? 0) + count * subCount);
                }
            }
            combos = next;
        }
        const result = new Map<string, number>();
        for (const [combo, count] of combos) {
            const canonical = (tree.labels[node] ?? node) + (combo === "" ? "" : `(${combo})`);
            result.set(canonical, (result.get(canonical) ?? 0) + count);
        }
        return result;
    };
    return enumerate(root);
}

function oracle(a: TreeSpec, b: TreeSpec): number {
    const left = subsetMultiplicities(a);
    const right = subsetMultiplicities(b);
    let total = 0;
    for (const [key, count] of left) {
        total += count * (right.get(key) ?? 0);
    }
    return total;
}

function collect(input: unknown = subsetTreeKernel.defaultInput) {
    return [...subsetTreeKernel.run(input)];
}

describe("SubsetTreeKernel", () => {
    it("matches exhaustive subset-tree enumeration", () => {
        const task = subsetTreeKernel.defaultInput as { treeA: TreeSpec; treeB: TreeSpec };
        const expected = oracle(task.treeA, task.treeB);
        const actual = collect().at(-1)!.meta.kernel as number;
        expect(actual).toBe(expected);
        expect(actual).toBe(3);
    });

    it("is symmetric in the two trees", () => {
        const task = subsetTreeKernel.defaultInput as { treeA: TreeSpec; treeB: TreeSpec };
        const forward = collect({ treeA: task.treeA, treeB: task.treeB }).at(-1)!.meta.kernel;
        const backward = collect({ treeA: task.treeB, treeB: task.treeA }).at(-1)!.meta.kernel;
        expect(forward).toBe(backward);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = subsetTreeKernel.pseudocode ?? [];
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

    it("terminates on a cyclic parent map", () => {
        const cyclic = {
            parentMap: { A1: "A2", A2: "A1" },
            ids: ["A1", "A2"],
            labels: { A1: "S", A2: "N" },
        };
        const frames = [...subsetTreeKernel.run({ treeA: cyclic, treeB: cyclic })];
        expect(frames.length).toBeGreaterThan(0);
        expect(Number(frames[frames.length - 1]?.meta["kernel"])).toBe(0);
    });
});
