/**
 * slash-burn-decomposition.test.ts - Independent replay of the decomposition,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./slash-burn-decomposition";
import type { VisualFrame } from "@/types";

type Adjacency = Record<string, string[]>;

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function neighborsOf(adjacency: Adjacency): Map<string, Set<string>> {
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat().map(String)]),
    ];
    const neighbors = new Map<string, Set<string>>(
        labels.map((label) => [label, new Set<string>()]),
    );
    for (const [from, targets] of Object.entries(adjacency)) {
        for (const target of targets) {
            neighbors.get(from)?.add(target);
            neighbors.get(target)?.add(from);
        }
    }
    return neighbors;
}

function componentsOf(vertices: Set<string>, neighbors: Map<string, Set<string>>): string[][] {
    const seen = new Set<string>();
    const out: string[][] = [];
    for (const start of [...vertices].sort()) {
        if (seen.has(start)) continue;
        const queue = [start];
        const component: string[] = [];
        seen.add(start);
        while (queue.length > 0) {
            const current = queue.shift() as string;
            component.push(current);
            for (const next of neighbors.get(current) ?? []) {
                if (vertices.has(next) && !seen.has(next)) {
                    seen.add(next);
                    queue.push(next);
                }
            }
        }
        out.push(component.sort());
    }
    return out;
}

function checkReplay(frames: VisualFrame[], adjacency: Adjacency, k: number): void {
    const labels = [...neighborsOf(adjacency).keys()].sort();
    const neighbors = neighborsOf(adjacency);
    const residual = new Set(labels);
    const replayOrder: string[] = [];

    for (const frame of frames) {
        const meta = frame.meta;
        if (Array.isArray(meta["hubs"])) {
            const roundHubs = (meta["hubs"] as string[]).slice();
            const degree = new Map(
                [...residual].map((label) => [
                    label,
                    [...(neighbors.get(label) ?? [])].filter((next) => residual.has(next)).length,
                ]),
            );
            const ranked = [...residual].sort(
                (a, b) => (degree.get(b) ?? 0) - (degree.get(a) ?? 0) || a.localeCompare(b),
            );
            expect(roundHubs).toEqual(ranked.slice(0, Math.min(k, ranked.length)));
            for (const hub of roundHubs) {
                expect(residual.has(hub)).toBe(true);
                residual.delete(hub);
                replayOrder.push(hub);
            }
        }
        if (Array.isArray(meta["components"])) {
            expect(meta["components"]).toEqual(componentsOf(residual, neighbors));
        }
        if (residual.size > 0 && (Array.isArray(meta["kept"]) || Array.isArray(meta["emitted"]))) {
            const sorted = [...componentsOf(residual, neighbors)].sort(
                (a, b) => b.length - a.length || (a[0] ?? "").localeCompare(b[0] ?? ""),
            );
            if (Array.isArray(meta["kept"])) {
                expect(meta["kept"]).toEqual(sorted[0] ?? []);
            }
            if (Array.isArray(meta["emitted"])) {
                const others = sorted.slice(1);
                expect(meta["emitted"]).toEqual(others);
                for (const component of others) {
                    for (const label of component) {
                        residual.delete(label);
                        replayOrder.push(label);
                    }
                }
            }
        }
    }

    expect(residual.size).toBe(0);
    const finalOrder = frames.at(-1)?.meta["order"] as string[];
    expect(finalOrder).toEqual(replayOrder);
    expect([...finalOrder].sort()).toEqual(labels);
}

describe("SlashBurn Decomposition", () => {
    it("replays every round against an independent simulation", () => {
        const input = mod.defaultInput as { adjacency: Adjacency; k: number };
        const frames = collect();
        checkReplay(frames, input.adjacency, input.k);

        const triangle: Adjacency = { A: ["B", "C"], B: ["A", "C"], C: ["A", "B"] };
        checkReplay(collect({ adjacency: triangle, k: 1 }), triangle, 1);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            referenced.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lines.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeGreaterThan(1);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
