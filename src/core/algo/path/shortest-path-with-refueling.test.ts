/**
 * shortest-path-with-refueling.test.ts – Contract, Dijkstra oracle, and plan replay.
 */

import { describe, expect, it } from "vitest";
import refuel from "./shortest-path-with-refueling";

type Edge = [string, string, number];
type Config = {
    vertices: string[];
    edges: Edge[];
    prices: Record<string, number>;
    capacity: number;
    start: string;
    target: string;
    initialFuel: number;
};

const config = refuel.defaultInput as Config;
const collect = () => [...refuel.run(refuel.defaultInput)];

const oracleCost = (): number => {
    const adjacency = new Map<string, Array<{ to: string; distance: number }>>(
        config.vertices.map((vertex) => [vertex, []]),
    );
    for (const [from, to, distance] of config.edges) {
        adjacency.get(from)?.push({ to, distance });
        adjacency.get(to)?.push({ to: from, distance });
    }
    const dist = new Map<string, number>([[`${config.start}|${config.initialFuel}`, 0]]);
    const queue: Array<{ vertex: string; fuel: number; cost: number }> = [
        { vertex: config.start, fuel: config.initialFuel, cost: 0 },
    ];
    while (queue.length > 0) {
        queue.sort((a, b) => a.cost - b.cost);
        const current = queue.shift();
        if (!current) {
            break;
        }
        const key = `${current.vertex}|${current.fuel}`;
        if (current.cost > (dist.get(key) ?? Infinity)) {
            continue;
        }
        if (current.vertex === config.target) {
            return current.cost;
        }
        if (current.fuel < config.capacity) {
            const nextKey = `${current.vertex}|${current.fuel + 1}`;
            const nextCost = current.cost + (config.prices[current.vertex] ?? 0);
            if (nextCost < (dist.get(nextKey) ?? Infinity)) {
                dist.set(nextKey, nextCost);
                queue.push({ vertex: current.vertex, fuel: current.fuel + 1, cost: nextCost });
            }
        }
        for (const road of adjacency.get(current.vertex) ?? []) {
            if (current.fuel < road.distance) {
                continue;
            }
            const nextKey = `${road.to}|${current.fuel - road.distance}`;
            if (current.cost < (dist.get(nextKey) ?? Infinity)) {
                dist.set(nextKey, current.cost);
                queue.push({ vertex: road.to, fuel: current.fuel - road.distance, cost: current.cost });
            }
        }
    }
    return Infinity;
};

const edgeDistance = (from: string, to: string): number | null => {
    const edge = config.edges.find(
        ([a, b]) => (a === from && b === to) || (a === to && b === from),
    );
    return edge ? edge[2] : null;
};

describe("Shortest Path with Refueling", () => {
    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("graph");
            expect(typeof frame.description).toBe("string");
            expect(frame.meta).toBeTypeOf("object");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(refuel.pseudocode?.length ?? 0);
        });
    });

    it("matches an independent state-graph Dijkstra oracle", () => {
        const expected = oracleCost();
        expect(Number.isFinite(expected)).toBe(true);
        const final = collect().at(-1);
        expect(final?.meta.cost).toBe(expected);
    });

    it("replays the reported plan to the same cost and fuel", () => {
        const final = collect().at(-1);
        const plan = String(final?.meta.plan);
        expect(plan.length).toBeGreaterThan(0);
        let vertex = config.start;
        let fuel = config.initialFuel;
        let cost = 0;
        for (const part of plan.split(" → ")) {
            if (part.startsWith("buy ")) {
                const [amountText, at] = part.slice(4).split("@");
                const amount = Number(amountText);
                expect(at).toBe(vertex);
                expect(fuel + amount).toBeLessThanOrEqual(config.capacity);
                fuel += amount;
                cost += amount * (config.prices[vertex] ?? 0);
            } else if (part.startsWith("drive ")) {
                const [from, to] = part.slice(6).split("→");
                expect(from).toBe(vertex);
                const distance = edgeDistance(from as string, to as string);
                expect(distance).not.toBeNull();
                expect(fuel).toBeGreaterThanOrEqual(distance as number);
                fuel -= distance as number;
                vertex = to as string;
            } else {
                throw new Error(`Unknown plan step: ${part}`);
            }
        }
        expect(vertex).toBe(config.target);
        expect(cost).toBe(final?.meta.cost);
        expect(fuel).toBe(final?.meta.fuel);
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(collect().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (refuel.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic across repeated runs", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
    });

    it("terminates with a bounded number of frames", () => {
        expect(collect().length).toBeLessThan(5000);
    });
});
