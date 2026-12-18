/**
 * incremental-topological-sort.test.ts - Independent cycle-detection oracle,
 * per-frame order invariant, frame shape, pseudocode coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./incremental-topological-sort";
import type { VisualFrame } from "@/types";

type Pair = [string, string];

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function parseEdge(text: string): Pair {
    const [u, v] = text.split("->");
    return [u as string, v as string];
}

/** Independent oracle: accept an edge exactly when it creates no cycle. */
function oracle(
    vertices: string[],
    initial: Pair[],
    insertions: Pair[],
): {
    accepted: string[];
    rejected: string[];
} {
    const out = new Map<string, Set<string>>(vertices.map((v) => [v, new Set<string>()]));
    const accepted: string[] = [];
    for (const [u, v] of initial) {
        out.get(u)?.add(v);
        accepted.push(`${u}->${v}`);
    }
    const rejected: string[] = [];
    for (const [u, v] of insertions) {
        const seen = new Set<string>([v]);
        const stack = [v];
        let reaches = false;
        while (stack.length > 0) {
            const x = stack.pop() as string;
            if (x === u) {
                reaches = true;
                break;
            }
            for (const y of out.get(x) ?? []) {
                if (!seen.has(y)) {
                    seen.add(y);
                    stack.push(y);
                }
            }
        }
        if (reaches) rejected.push(`${u}->${v}`);
        else {
            out.get(u)?.add(v);
            accepted.push(`${u}->${v}`);
        }
    }
    return { accepted, rejected };
}

function checkOrderInvariant(frame: VisualFrame): void {
    const order = frame.meta["order"] as string[] | undefined;
    const accepted = frame.meta["accepted"] as string[] | undefined;
    if (!order || !accepted) return;
    const position = new Map(order.map((v, i) => [v, i]));
    expect(new Set(order).size).toBe(order.length);
    for (const text of accepted) {
        const [u, v] = parseEdge(text);
        expect(position.get(u)).toBeLessThan(position.get(v) as number);
    }
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        checkOrderInvariant(frame);
    });
}

function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function randomCase(seed: number): { vertices: string[]; edges: Pair[]; insertions: Pair[] } {
    const rand = lcg(seed);
    const vertices = Array.from({ length: 6 }, (_, i) => String.fromCharCode(65 + i));
    const shuffled = [...vertices].sort(() => rand() - 0.5);
    const edges: Pair[] = [];
    for (let i = 0; i < shuffled.length; i += 1) {
        for (let j = i + 1; j < shuffled.length; j += 1) {
            if (rand() < 0.25) edges.push([shuffled[i], shuffled[j]]);
        }
    }
    const insertions: Pair[] = [];
    for (let t = 0; t < 8; t += 1) {
        const a = Math.floor(rand() * vertices.length);
        const b = Math.floor(rand() * vertices.length);
        if (a !== b) insertions.push([vertices[a], vertices[b]]);
    }
    return { vertices, edges, insertions };
}

describe("Incremental Topological Sort", () => {
    it("matches an independent cycle-detection oracle", () => {
        const cases = [
            mod.defaultInput as { vertices: string[]; edges: Pair[]; insertions: Pair[] },
            randomCase(3),
            randomCase(11),
            randomCase(29),
            {
                vertices: ["A", "B", "C", "D"],
                edges: [
                    ["A", "B"],
                    ["C", "D"],
                ] as Pair[],
                insertions: [
                    ["B", "C"],
                    ["D", "A"],
                    ["A", "C"],
                ] as Pair[],
            },
        ];
        for (const task of cases) {
            const frames = collect(task);
            checkFrames(frames);
            const last = frames.at(-1) as VisualFrame;
            const expected = oracle(task.vertices, task.edges, task.insertions);
            expect(last.meta["accepted"]).toEqual(expected.accepted);
            expect(last.meta["rejected"]).toEqual(expected.rejected);
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set(collect(mod.defaultInput).map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        const first = collect(mod.defaultInput).map((frame) => frame.description);
        const second = collect(mod.defaultInput).map((frame) => frame.description);
        expect(first).toEqual(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const _frame of generator) frames += 1;
        expect(frames).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
