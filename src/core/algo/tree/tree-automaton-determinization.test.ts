import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import determinize from "./tree-automaton-determinization";

interface TreeNode {
    label: string;
    children: TreeNode[];
}

interface Automaton {
    states: string[];
    accepting: string[];
    leaf: Record<string, string[]>;
    unary: Record<string, Array<[string, string]>>;
    binary: Record<string, Array<[string, string, string]>>;
}

interface Task {
    automaton: Automaton;
    tree: TreeNode;
}

function collect(input: unknown): VisualFrame[] {
    return [...determinize.run(input)];
}

function postorder(tree: TreeNode): TreeNode[] {
    const list: TreeNode[] = [];
    const visit = (node: TreeNode): void => {
        for (const child of node.children) {
            visit(child);
        }
        list.push(node);
    };
    visit(tree);
    return list;
}

/** Brute force: is there any consistent state assignment with an accepting root? */
function bruteAccept(task: Task): boolean {
    const { automaton, tree } = task;
    const nodes = postorder(tree);
    const assignment = new Map<TreeNode, string>();
    let found = false;

    const assign = (index: number): void => {
        if (found) {
            return;
        }
        if (index === nodes.length) {
            if (automaton.accepting.includes(assignment.get(tree) as string)) {
                found = true;
            }
            return;
        }
        const node = nodes[index] as TreeNode;
        const children = node.children.map((child) => assignment.get(child) as string);
        for (const state of automaton.states) {
            let allowed = false;
            if (children.length === 0) {
                allowed = (automaton.leaf[node.label] ?? []).includes(state);
            } else if (children.length === 1) {
                allowed = (automaton.unary[node.label] ?? []).some(
                    ([child, parent]) => child === children[0] && parent === state,
                );
            } else {
                allowed = (automaton.binary[node.label] ?? []).some(
                    ([left, right, parent]) =>
                        left === children[0] && right === children[1] && parent === state,
                );
            }
            if (allowed) {
                assignment.set(node, state);
                assign(index + 1);
                assignment.delete(node);
            }
        }
    };

    assign(0);
    return found;
}

function allTrees(size: number): TreeNode[] {
    if (size <= 1) {
        return [{ label: "a", children: [] }];
    }
    const trees: TreeNode[] = [];
    for (const child of allTrees(size - 1)) {
        trees.push({ label: "g", children: [child] });
    }
    for (let left = 1; left < size - 1; left += 1) {
        for (const first of allTrees(left)) {
            for (const second of allTrees(size - 1 - left)) {
                trees.push({ label: "f", children: [first, second] });
            }
        }
    }
    return trees;
}

const automaton: Automaton = {
    states: ["p", "q"],
    accepting: ["q"],
    leaf: { a: ["p"] },
    unary: {
        g: [
            ["p", "q"],
            ["q", "p"],
        ],
    },
    binary: {
        f: [
            ["p", "p", "p"],
            ["p", "q", "q"],
            ["q", "p", "q"],
            ["q", "q", "p"],
        ],
    },
};

describe("Tree Automaton Determinization", () => {
    it("accepts exactly the same trees as the nondeterministic automaton", () => {
        let checked = 0;
        for (let size = 1; size <= 5; size += 1) {
            for (const tree of allTrees(size)) {
                const task: Task = { automaton, tree };
                const expected = bruteAccept(task);
                const last = collect(task).at(-1) as VisualFrame;
                expect(last.meta.accepting).toBe(expected);
                checked += 1;
            }
        }
        expect(checked).toBe(17);
    });

    it("labels the root with the full reachable set", () => {
        const last = collect(determinize.defaultInput).at(-1) as VisualFrame;
        expect(last.meta.subset).toBe("q");
        expect(last.meta.accepting).toBe(true);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(determinize.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("tree");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(determinize.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(determinize.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(determinize.defaultInput);
        expect(first.length).toBeLessThan(100);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(determinize.defaultInput)));
    });
});
