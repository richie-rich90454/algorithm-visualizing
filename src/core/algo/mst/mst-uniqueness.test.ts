/**
 * mst-uniqueness.test.ts – Compares the tie test against exhaustive spanning
 * tree enumeration.
 */

import { describe, expect, it } from "vitest";
import mstUniqueness from "./mst-uniqueness";
import type { VisualFrame } from "@/types";

interface Task {
    vertices: string[];
    edges: Array<[string, string, number]>;
}

function collect(input: unknown = mstUniqueness.defaultInput): VisualFrame[] {
    return [...mstUniqueness.run(input)];
}

function minimumTreeWeight(task: Task): { weight: number; count: number } {
    const need = task.vertices.length - 1;
    let best = Infinity;
    let count = 0;
    const chosen: number[] = [];
    const evaluate = (): void => {
        const parent = new Map<string, string>(task.vertices.map((v) => [v, v]));
        const find = (x: string): string => {
            let root = x;
            while ((parent.get(root) ?? root) !== root) {
                root = parent.get(root) ?? root;
            }
            return root;
        };
        let weight = 0;
        for (const index of chosen) {
            const edge = task.edges[index];
            if (!edge) {
                return;
            }
            const [u, v, w] = edge;
            const ru = find(u);
            const rv = find(v);
            if (ru === rv) {
                return;
            }
            parent.set(ru, rv);
            weight += w;
        }
        const root = find(task.vertices[0] ?? "");
        if (!task.vertices.every((v) => find(v) === root)) {
            return;
        }
        if (weight < best) {
            best = weight;
            count = 1;
        } else if (weight === best) {
            count += 1;
        }
    };
    const choose = (start: number): void => {
        if (chosen.length === need) {
            evaluate();
            return;
        }
        for (let index = start; index < task.edges.length; index += 1) {
            chosen.push(index);
            choose(index + 1);
            chosen.pop();
        }
    };
    choose(0);
    return { weight: best, count };
}

describe("MstUniqueness", () => {
    const frames = collect();

    it("emits well-formed frames that reference every pseudocode line", () => {
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            const line = frame.codeLineNumber ?? -1;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mstUniqueness.pseudocode?.length ?? 0);
            lines.add(line);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(
            (mstUniqueness.pseudocode ?? []).map((_, index) => index),
        );
    });

    it("matches exhaustive enumeration on the tied graph", () => {
        const oracle = minimumTreeWeight(mstUniqueness.defaultInput as Task);
        const last = frames[frames.length - 1] as VisualFrame;
        expect(oracle.count).toBeGreaterThan(1);
        expect(last.meta.unique).toBe(false);
        expect(Number(last.meta.mstWeight)).toBe(oracle.weight);
    });

    it("reports a unique MST when all weights are distinct", () => {
        const input: Task = {
            vertices: ["A", "B", "C", "D"],
            edges: [
                ["A", "B", 1],
                ["B", "C", 2],
                ["C", "D", 3],
                ["A", "C", 4],
                ["B", "D", 5],
            ],
        };
        const oracle = minimumTreeWeight(input);
        const run = collect(input);
        const last = run[run.length - 1] as VisualFrame;
        expect(oracle.count).toBe(1);
        expect(last.meta.unique).toBe(true);
        expect(Number(last.meta.mstWeight)).toBe(oracle.weight);
    });

    it("terminates and is deterministic", () => {
        const again = collect();
        expect(JSON.stringify(again)).toBe(JSON.stringify(frames));
        expect(frames.length).toBeGreaterThan(1);
    });
});
