/**
 * minimum-latency.test.ts – Exhaustive comparison, frame shape, determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./minimum-latency";

type Weighted = Record<string, Array<[string, number]>>;

function verticesOf(graph: Weighted): string[] {
    return [
        ...new Set([
            ...Object.keys(graph),
            ...Object.values(graph)
                .flat()
                .map(([v]) => v),
        ]),
    ].sort();
}

function distances(graph: Weighted): Map<string, Map<string, number>> {
    const vertices = verticesOf(graph);
    const dist = new Map(
        vertices.map((v) => [v, new Map(vertices.map((w) => [w, v === w ? 0 : Infinity]))]),
    );
    for (const [u, neighbors] of Object.entries(graph)) {
        for (const [v, weight] of neighbors) {
            const row = dist.get(u) as Map<string, number>;
            if (weight < (row.get(v) ?? Infinity)) {
                row.set(v, weight);
            }
        }
    }
    for (const k of vertices) {
        for (const i of vertices) {
            for (const j of vertices) {
                const through =
                    (dist.get(i)?.get(k) ?? Infinity) + (dist.get(k)?.get(j) ?? Infinity);
                const row = dist.get(i) as Map<string, number>;
                if (through < (row.get(j) ?? Infinity)) {
                    row.set(j, through);
                }
            }
        }
    }
    return dist;
}

function bruteLatency(graph: Weighted, start: string): number {
    const vertices = verticesOf(graph);
    const dist = distances(graph);
    const rest = vertices.filter((v) => v !== start);
    let best = Infinity;
    const walk = (order: string[], used: boolean[]): void => {
        if (order.length === vertices.length) {
            let time = 0;
            let total = 0;
            for (let i = 1; i < order.length; i += 1) {
                time += dist.get(order[i - 1] as string)?.get(order[i] as string) ?? Infinity;
                total += time;
            }
            best = Math.min(best, total);
            return;
        }
        for (let i = 0; i < rest.length; i += 1) {
            if (used[i]) {
                continue;
            }
            used[i] = true;
            order.push(rest[i] as string);
            walk(order, used);
            order.pop();
            used[i] = false;
        }
    };
    walk([start], new Array(rest.length).fill(false));
    return best;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.every((e) => e.type === "node")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Minimum Latency Problem", () => {
    it("matches exhaustive search on the default input", () => {
        const input = mod.defaultInput as { graph: Weighted; start: string };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const final = frames[frames.length - 1] as VisualFrame;
        expect(final.meta["latency"]).toBeCloseTo(bruteLatency(input.graph, input.start), 6);
    });

    it("reports a valid tour whose cost matches its own tables", () => {
        const input = mod.defaultInput as { graph: Weighted; start: string };
        const frames = [...mod.run(input)];
        const final = frames[frames.length - 1] as VisualFrame;
        const tour = final.meta["tour"] as string[];
        const vertices = verticesOf(input.graph);
        expect(tour[0]).toBe(input.start);
        expect([...tour].sort()).toEqual(vertices);
        const dist = distances(input.graph);
        let time = 0;
        let total = 0;
        for (let i = 1; i < tour.length; i += 1) {
            time += dist.get(tour[i - 1] as string)?.get(tour[i] as string) ?? Infinity;
            total += time;
        }
        expect(final.meta["latency"]).toBeCloseTo(total, 6);
    });

    it("is deterministic", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) {
            count += 1;
        }
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
