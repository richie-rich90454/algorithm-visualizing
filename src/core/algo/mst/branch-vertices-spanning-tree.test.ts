/**
 * branch-vertices-spanning-tree.test.ts – Independent enumeration oracle,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./branch-vertices-spanning-tree";
import type { VisualFrame } from "@/types";

interface Task {
    vertices: string[];
    edges: Array<[string, string, number]>;
}

const input = mod.defaultInput as Task;
const frames = (task: Task = input): VisualFrame[] => [...mod.run(task)];

function oracle(task: Task): { branch: number; weight: number; tree: number[] } {
    const need = task.vertices.length - 1;
    let best: { branch: number; weight: number; tree: number[] } | null = null;
    const chosen: number[] = [];

    const consider = (): void => {
        const parent = new Map<string, string>(task.vertices.map((v) => [v, v]));
        const find = (x: string): string => {
            let root = x;
            while ((parent.get(root) ?? root) !== root) {
                root = parent.get(root) ?? root;
            }
            return root;
        };
        for (const index of chosen) {
            const edge = task.edges[index];
            if (!edge) {
                return;
            }
            const ru = find(edge[0]);
            const rv = find(edge[1]);
            if (ru === rv) {
                return;
            }
            parent.set(ru, rv);
        }
        const root = find(task.vertices[0] as string);
        if (!task.vertices.every((v) => find(v) === root)) {
            return;
        }
        const degree = new Map<string, number>(task.vertices.map((v) => [v, 0]));
        let weight = 0;
        for (const index of chosen) {
            const edge = task.edges[index] as [string, string, number];
            degree.set(edge[0], (degree.get(edge[0]) ?? 0) + 1);
            degree.set(edge[1], (degree.get(edge[1]) ?? 0) + 1);
            weight += edge[2];
        }
        const branch = task.vertices.filter((v) => (degree.get(v) ?? 0) >= 3).length;
        const candidate = { branch, weight, tree: [...chosen] };
        if (
            best === null ||
            branch < best.branch ||
            (branch === best.branch && weight < best.weight) ||
            (branch === best.branch &&
                weight === best.weight &&
                candidate.tree.join(",") < best.tree.join(","))
        ) {
            best = candidate;
        }
    };

    const search = (start: number): void => {
        if (chosen.length === need) {
            consider();
            return;
        }
        for (let index = start; index < task.edges.length; index += 1) {
            chosen.push(index);
            search(index + 1);
            chosen.pop();
        }
    };
    search(0);
    if (best === null) {
        throw new Error("oracle found no spanning tree");
    }
    return best;
}

describe("Minimum Branch Vertices Spanning Tree", () => {
    const list = frames();
    const last = list[list.length - 1] as VisualFrame;

    it("emits well-formed frames that reference every pseudocode line", () => {
        const lines = new Set<number>();
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            const line = frame.codeLineNumber ?? -1;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(line);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
    });

    it("matches the independent spanning-tree oracle", () => {
        const expected = oracle(input);
        expect(Number(last.meta.bestBranch)).toBe(expected.branch);
        expect(Number(last.meta.bestWeight)).toBe(expected.weight);
        expect(last.meta.bestTree).toBe(expected.tree.join(","));
    });

    it("reports a tree whose degrees are consistent", () => {
        const tree = String(last.meta.bestTree)
            .split(",")
            .filter(Boolean)
            .map(Number);
        expect(tree.length).toBe(input.vertices.length - 1);
        const degree = new Map<string, number>(input.vertices.map((v) => [v, 0]));
        for (const index of tree) {
            const edge = input.edges[index] as [string, string, number];
            degree.set(edge[0], (degree.get(edge[0]) ?? 0) + 1);
            degree.set(edge[1], (degree.get(edge[1]) ?? 0) + 1);
        }
        const total = [...degree.values()].reduce((a, b) => a + b, 0);
        expect(total).toBe(2 * (input.vertices.length - 1));
        const branch = [...degree.values()].filter((d) => d >= 3).length;
        expect(branch).toBe(Number(last.meta.bestBranch));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(list));
        expect(list.length).toBeGreaterThan(1);
    });
});
