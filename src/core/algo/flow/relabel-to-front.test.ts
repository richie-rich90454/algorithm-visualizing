/**
 * relabel-to-front.test.ts – Tests for relabel-to-front max flow.
 */

import { describe, expect, it } from "vitest";
import relabelToFront from "./relabel-to-front";
import type { VisualFrame } from "@/types";

type Edge = [string, string, number];

function collect(input: unknown = relabelToFront.defaultInput): VisualFrame[] {
    return [...relabelToFront.run(input)];
}

/** Independent Edmonds-Karp max flow. */
function edmondsKarp(vertices: string[], edges: Edge[], source: string, sink: string): number {
    const cap = new Map<string, number>();
    const adj = new Map<string, string[]>(vertices.map((v) => [v, []]));
    for (const [u, v, c] of edges) {
        cap.set(`${u}>${v}`, (cap.get(`${u}>${v}`) ?? 0) + c);
        if (!cap.has(`${v}>${u}`)) {
            cap.set(`${v}>${u}`, 0);
        }
        adj.get(u)?.push(v);
        adj.get(v)?.push(u);
    }
    let total = 0;
    for (;;) {
        const parent = new Map<string, string>();
        const queue = [source];
        parent.set(source, "");
        while (queue.length > 0 && !parent.has(sink)) {
            const u = queue.shift() as string;
            for (const v of adj.get(u) ?? []) {
                if (!parent.has(v) && (cap.get(`${u}>${v}`) ?? 0) > 0) {
                    parent.set(v, u);
                    queue.push(v);
                }
            }
        }
        if (!parent.has(sink)) {
            return total;
        }
        let amount = Infinity;
        for (let v = sink; v !== source; v = parent.get(v) as string) {
            const u = parent.get(v) as string;
            amount = Math.min(amount, cap.get(`${u}>${v}`) ?? 0);
        }
        for (let v = sink; v !== source; v = parent.get(v) as string) {
            const u = parent.get(v) as string;
            cap.set(`${u}>${v}`, (cap.get(`${u}>${v}`) ?? 0) - amount);
            cap.set(`${v}>${u}`, (cap.get(`${v}>${u}`) ?? 0) + amount);
        }
        total += amount;
    }
}

describe("Relabel-to-front max flow", () => {
    it("emits well-formed frames", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber ?? 0).toBeLessThan(relabelToFront.pseudocode?.length ?? 0);
        });
    });

    it("terminates", () => {
        expect(collect().length).toBeLessThan(5000);
    });

    it("is deterministic", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });

    it("matches Edmonds-Karp on the default network", () => {
        const input = relabelToFront.defaultInput as { vertices: string[]; edges: Edge[]; source: string; sink: string };
        const last = collect().at(-1);
        expect(last?.meta.flow).toBe(edmondsKarp(input.vertices, input.edges as Edge[], input.source, input.sink));
    });

    it("matches Edmonds-Karp on several random-ish networks", () => {
        const cases: Array<{ vertices: string[]; edges: Edge[]; source: string; sink: string }> = [
            {
                vertices: ["s", "a", "b", "t"],
                edges: [["s", "a", 4], ["s", "b", 3], ["a", "b", 2], ["a", "t", 3], ["b", "t", 5]],
                source: "s",
                sink: "t",
            },
            {
                vertices: ["s", "a", "b", "c", "t"],
                edges: [
                    ["s", "a", 10],
                    ["s", "b", 10],
                    ["a", "b", 2],
                    ["a", "c", 4],
                    ["b", "c", 8],
                    ["b", "t", 9],
                    ["c", "t", 10],
                ],
                source: "s",
                sink: "t",
            },
            {
                vertices: ["s", "t"],
                edges: [["s", "t", 7]],
                source: "s",
                sink: "t",
            },
        ];
        for (const c of cases) {
            const last = collect(c).at(-1);
            expect(last?.meta.flow).toBe(edmondsKarp(c.vertices, c.edges, c.source, c.sink));
        }
    });
});
