import { describe, expect, it } from "vitest";
import mod from "./rotor-router-walk";

interface FrameLike {
    stepNumber: number;
    entities: unknown[];
    edges: unknown[];
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

function collect(input: unknown): FrameLike[] {
    const frames: FrameLike[] = [];
    for (const frame of mod.run(input)) frames.push(frame as FrameLike);
    return frames;
}

function simulate(
    graph: Record<string, string[]>,
    start: string,
    steps: number,
): { position: string; visits: Record<string, number> } {
    const labels = [...new Set([...Object.keys(graph), ...Object.values(graph).flat()])].sort();
    const rotor: Record<string, number> = {};
    const visits: Record<string, number> = {};
    for (const v of labels) {
        rotor[v] = 0;
        visits[v] = 0;
    }
    visits[start] = 1;
    let position = start;
    for (let s = 0; s < steps; s += 1) {
        const neighbors = graph[position] ?? [];
        if (neighbors.length === 0) break;
        const index = (rotor[position] ?? 0) % neighbors.length;
        const next = neighbors[index] as string;
        rotor[position] = index + 1;
        visits[next] = (visits[next] ?? 0) + 1;
        position = next;
    }
    return { position, visits };
}

describe("Rotor-Router Walk", () => {
    it("matches an independent simulation", () => {
        const input = mod.defaultInput as {
            graph: Record<string, string[]>;
            start: string;
            steps: number;
        };
        const frames = collect(input);
        const last = frames[frames.length - 1] as FrameLike;
        const oracle = simulate(input.graph, input.start, input.steps);
        expect(last.meta.position).toBe(oracle.position);
        expect(last.meta.visits).toEqual(oracle.visits);
    });

    it("emits well-formed frames with in-range pseudocode lines", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(0);
        frames.forEach((frame, i) => {
            expect(frame.stepNumber).toBe(i);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        });
    });

    it("is deterministic", () => {
        const a = JSON.stringify(collect(mod.defaultInput));
        const b = JSON.stringify(collect(mod.defaultInput));
        expect(a).toBe(b);
    });
});
