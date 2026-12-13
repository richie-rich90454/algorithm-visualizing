/**
 * hobbs-algorithm.test.ts - Independent reimplementation of the search order,
 * hand-checked antecedents, agreement filtering, frame shape, pseudocode
 * coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./hobbs-algorithm";
import type { VisualFrame } from "@/types";

type Gender = "m" | "f" | "n";
type Num = "sg" | "pl" | "n";

interface Node {
    label: string;
    text?: string;
    gender?: Gender;
    number?: Num;
    children?: Node[];
}

interface Task {
    tree: Node;
    pronoun: string;
    gender: Gender;
    number: Num;
}

interface Entry {
    node: Node;
    parent: number;
    children: number[];
}

function framesOf(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function flatten(root: Node): Entry[] {
    const entries: Entry[] = [];
    const visit = (node: Node, parent: number): number => {
        const index = entries.length;
        const entry: Entry = { node, parent, children: [] };
        entries.push(entry);
        for (const child of node.children ?? []) entry.children.push(visit(child, index));
        return index;
    };
    visit(root, -1);
    return entries;
}

function agrees(node: Node, task: Task): boolean {
    const gender = node.gender ?? "n";
    const number = node.number ?? "n";
    return (
        (gender === "n" || task.gender === "n" || gender === task.gender) &&
        (number === "n" || task.number === "n" || number === task.number)
    );
}

/** Independent search: collect left-sibling subtrees at each NP or S ancestor. */
function oracle(task: Task): string | null {
    const entries = flatten(task.tree);
    const pronoun = entries.findIndex((entry) => entry.node.text?.toLowerCase() === task.pronoun.toLowerCase());
    if (pronoun < 0) return null;
    let childOnPath = pronoun;
    for (let index = entries[pronoun]!.parent; index >= 0; index = entries[index]!.parent) {
        const entry = entries[index]!;
        if (entry.node.label === "NP" || entry.node.label === "S") {
            const found: number[] = [];
            const bfs = (root: number): void => {
                const queue = [root];
                while (queue.length > 0) {
                    const at = queue.shift()!;
                    const candidate = entries[at]!;
                    if (candidate.node.label === "NP") found.push(at);
                    queue.push(...candidate.children);
                }
            };
            for (const child of entry.children) {
                if (child === childOnPath) break;
                bfs(child);
            }
            for (const at of found) {
                if (agrees(entries[at]!.node, task)) return entries[at]!.node.text ?? entries[at]!.node.label;
            }
        }
        childOnPath = index;
    }
    return null;
}

function checkFrames(frames: VisualFrame[], nodes: number): void {
    expect(frames.length).toBeGreaterThan(2);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.length).toBe(nodes);
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        expect(frame.edges.length).toBe(nodes - 1);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        lines.add(frame.codeLineNumber as number);
    });
    expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode?.map((_, i) => i));
}

describe("Hobbs Pronoun Resolution", () => {
    const input = mod.defaultInput as Task;

    it("resolves the default pronoun to the masculine noun across the sentence", () => {
        const last = framesOf(input).at(-1)!;
        expect(last.meta["antecedent"]).toBe("the boy");
        expect(last.meta["antecedent"]).toBe(oracle(input));
    });

    it("rejects the nearer feminine noun before accepting the farther one", () => {
        const tested = framesOf(input)
            .filter((frame) => frame.codeLineNumber === 3)
            .map((frame) => frame.meta["currentLabel"]);
        expect(tested).toEqual(["the girl", "the boy"]);
    });

    it("takes the nearest agreeing noun phrase", () => {
        const task: Task = {
            tree: {
                label: "S",
                children: [
                    { label: "NP", text: "Alice", gender: "f", number: "sg" },
                    {
                        label: "VP",
                        children: [
                            { label: "V", text: "saw" },
                            { label: "NP", children: [{ label: "NP", text: "her", gender: "f", number: "sg" }] },
                        ],
                    },
                ],
            },
            pronoun: "her",
            gender: "f",
            number: "sg",
        };
        const last = framesOf(task).at(-1)!;
        expect(last.meta["antecedent"]).toBe(oracle(task));
    });

    it("returns none when no noun phrase agrees", () => {
        const task: Task = {
            tree: {
                label: "S",
                children: [
                    { label: "NP", text: "the man", gender: "m", number: "sg" },
                    { label: "VP", children: [{ label: "NP", text: "she", gender: "f", number: "sg" }] },
                ],
            },
            pronoun: "she",
            gender: "f",
            number: "sg",
        };
        const last = framesOf(task).at(-1)!;
        expect(last.meta["antecedent"]).toBeNull();
        expect(oracle(task)).toBeNull();
    });

    it("filters singular candidates for a plural pronoun", () => {
        const task: Task = {
            tree: {
                label: "S",
                children: [
                    { label: "NP", text: "the cat", gender: "n", number: "sg" },
                    { label: "NP", text: "the dogs", gender: "n", number: "pl" },
                    { label: "VP", children: [{ label: "NP", text: "they", gender: "n", number: "pl" }] },
                ],
            },
            pronoun: "they",
            gender: "n",
            number: "pl",
        };
        const last = framesOf(task).at(-1)!;
        expect(last.meta["antecedent"]).toBe("the dogs");
        expect(last.meta["antecedent"]).toBe(oracle(task));
    });

    it("matches the oracle on every candidate tree", () => {
        for (const task of [input, { ...input, gender: "f" as Gender }, { ...input, number: "pl" as Num }]) {
            expect(framesOf(task).at(-1)!.meta["antecedent"]).toBe(oracle(task));
        }
    });

    it("emits well-formed tree frames covering every pseudocode line", () => {
        const entries = flatten(input.tree);
        checkFrames(framesOf(input), entries.length);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(framesOf())).toBe(JSON.stringify(framesOf()));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(framesOf().length);
        expect(generator.next().done).toBe(true);
    });
});
