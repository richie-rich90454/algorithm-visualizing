/**
 * shortest-path-with-coupons.test.ts - Independent oracle, frame shape,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./shortest-path-with-coupons";

interface Input {
    graph: Record<string, Array<[string, number]>>;
    start: string;
    target: string;
    coupons: number;
}

/** Plain state-expanded Dijkstra written independently from the module. */
function oracle(input: Input): { cost: number; used: number } {
    const best = new Map<string, number>();
    const vertices = Object.keys(input.graph);
    for (const v of vertices) {
        for (let c = 0; c <= input.coupons; c += 1) best.set(`${v}|${c}`, Infinity);
    }
    best.set(`${input.start}|0`, 0);
    const done = new Set<string>();
    for (;;) {
        let pick = "";
        let pickCost = Infinity;
        for (const [key, cost] of best) {
            if (!done.has(key) && cost < pickCost) {
                pick = key;
                pickCost = cost;
            }
        }
        if (pick === "") break;
        done.add(pick);
        const [v = "", cText = "0"] = pick.split("|");
        const c = Number(cText);
        for (const [u, w] of input.graph[v] ?? []) {
            const paid = `${u}|${c}`;
            if (pickCost + w < (best.get(paid) ?? Infinity)) best.set(paid, pickCost + w);
            if (c < input.coupons) {
                const free = `${u}|${c + 1}`;
                if (pickCost < (best.get(free) ?? Infinity)) best.set(free, pickCost);
            }
        }
    }
    let cost = Infinity;
    let used = 0;
    for (let c = 0; c <= input.coupons; c += 1) {
        const value = best.get(`${input.target}|${c}`) ?? Infinity;
        if (value < cost) {
            cost = value;
            used = c;
        }
    }
    return { cost, used };
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

function randomInput(random: () => number): Input {
    const n = 4 + Math.floor(random() * 3);
    const names = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
    const graph: Record<string, Array<[string, number]>> = {};
    names.forEach((name) => {
        graph[name] = [];
    });
    for (let i = 0; i < n; i += 1) {
        for (let j = 0; j < n; j += 1) {
            if (i !== j && random() < 0.35) {
                graph[names[i]!]!.push([names[j]!, 1 + Math.floor(random() * 6)]);
            }
        }
    }
    return { graph, start: names[0]!, target: names[n - 1]!, coupons: Math.floor(random() * 3) };
}

function drain(data: unknown): VisualFrame[] {
    return [...mod.run(data)];
}

describe("Shortest Path with Coupons", () => {
    it("matches the independent oracle on the default input", () => {
        const input = mod.defaultInput as Input;
        const expected = oracle(input);
        const frames = drain(input);
        const last = frames[frames.length - 1] as VisualFrame;
        expect(last.meta.distance).toBe(expected.cost);
        expect(last.meta.couponsUsed).toBe(expected.used);
    });

    it("matches the oracle on random graphs", () => {
        const random = seeded(20260101);
        for (let trial = 0; trial < 25; trial += 1) {
            const input = randomInput(random);
            const expected = oracle(input);
            const frames = drain(input);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(last.meta.distance, `trial ${trial}`).toBe(expected.cost);
        }
    });

    it("uses one coupon at most once per edge and stays optimal", () => {
        const input: Input = {
            graph: { A: [["B", 5]], B: [["C", 5]], C: [] },
            start: "A",
            target: "C",
            coupons: 1,
        };
        const last = drain(input).at(-1) as VisualFrame;
        expect(last.meta.distance).toBe(5);
        expect(last.meta.couponsUsed).toBe(1);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain(mod.defaultInput);
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            expect(ids.size).toBe(frame.entities.length);
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain(mod.defaultInput))).toBe(JSON.stringify(drain(mod.defaultInput)));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
