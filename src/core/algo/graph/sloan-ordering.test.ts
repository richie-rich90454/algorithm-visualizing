/**
 * sloan-ordering.test.ts - Independent metric oracle, path optimality, frame
 * shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./sloan-ordering";
import type { VisualFrame } from "@/types";

type Adj = Record<string, string[]>;

function normalize(adjacency: Adj): Adj {
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const out: Adj = {};
    for (const label of labels) out[label] = [];
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            if (u === v || !out[v]) continue;
            if (!out[u].includes(v)) out[u].push(v);
            if (!out[v].includes(u)) out[v].push(u);
        }
    }
    for (const label of labels) out[label].sort();
    return out;
}

function metrics(
    adjacency: Adj,
    order: string[],
): { profile: number; wavefront: number; bandwidth: number } {
    const position = new Map(order.map((v, index) => [v, index]));
    let profile = 0;
    let wavefront = 0;
    for (const v of order) {
        const p = position.get(v) as number;
        let low = p;
        for (const u of adjacency[v]) low = Math.min(low, position.get(u) as number);
        profile += p - low;
        wavefront = Math.max(wavefront, p - low);
    }
    let bandwidth = 0;
    for (const [u, neighbors] of Object.entries(adjacency)) {
        for (const v of neighbors) {
            bandwidth = Math.max(
                bandwidth,
                Math.abs((position.get(u) as number) - (position.get(v) as number)),
            );
        }
    }
    return { profile, wavefront, bandwidth };
}

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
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
    });
}

describe("Sloan Ordering", () => {
    it("reports metrics that match an independent recomputation", () => {
        const graphs: Adj[] = [
            (mod.defaultInput as { graph: Adj }).graph,
            { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C"] },
            { A: ["B", "C", "D"], B: ["A"], C: ["A"], D: ["A"] },
            { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] },
            { A: [] },
        ];
        for (const graph of graphs) {
            const frames = collect({ graph });
            checkFrames(frames);
            const last = frames.at(-1) as VisualFrame;
            const order = String(last.meta["order"]).split(",");
            const adjacency = normalize(graph);
            expect(order.length).toBe(Object.keys(adjacency).length);
            expect(new Set(order).size).toBe(order.length);
            for (const v of order) expect(adjacency[v]).toBeDefined();
            const expected = metrics(adjacency, order);
            expect(Number(last.meta["profile"])).toBe(expected.profile);
            expect(Number(last.meta["wavefront"])).toBe(expected.wavefront);
            expect(Number(last.meta["bandwidth"])).toBe(expected.bandwidth);
        }
    });

    it("is optimal on a path: bandwidth 1 and profile n - 1", () => {
        const graph: Adj = { A: ["B"], B: ["A", "C"], C: ["B", "D"], D: ["C", "E"], E: ["D"] };
        const last = collect({ graph }).at(-1) as VisualFrame;
        expect(Number(last.meta["bandwidth"])).toBe(1);
        expect(Number(last.meta["profile"])).toBe(4);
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
