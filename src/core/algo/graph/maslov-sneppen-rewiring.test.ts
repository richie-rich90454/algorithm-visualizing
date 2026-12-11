import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./maslov-sneppen-rewiring";

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(edge.sourceId).not.toBe(edge.targetId);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

function degreeOf(edges: string[]): Record<string, number> {
    const degree: Record<string, number> = {};
    for (const edge of edges) {
        const [a, b] = edge.split("-") as [string, string];
        degree[a] = (degree[a] ?? 0) + 1;
        degree[b] = (degree[b] ?? 0) + 1;
    }
    return degree;
}

describe("Maslov-Sneppen Rewiring", () => {
    it("preserves the degree sequence on every frame and stays simple", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const initial = frames[0]!.meta["edges"] as string[];
        const initialDegree = degreeOf(initial);
        for (const frame of frames) {
            const edges = frame.meta["edges"] as string[];
            expect(new Set(edges).size).toBe(edges.length);
            expect(degreeOf(edges)).toEqual(initialDegree);
        }
    });

    it("counts every trial as accepted or rejected", () => {
        const swaps = (mod.defaultInput as { swaps: number }).swaps;
        const last = [...mod.run(mod.defaultInput)].at(-1)!;
        expect((last.meta["accepted"] as number) + (last.meta["rejected"] as number)).toBe(swaps);
        expect(last.meta["accepted"] as number).toBeGreaterThan(0);
        expect(last.meta["rejected"] as number).toBeGreaterThan(0);
    });

    it("references every pseudocode line", () => {
        const lines = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode!.length);
    });

    it("is deterministic and terminates", () => {
        const a = [...mod.run(mod.defaultInput)];
        const b = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(a)).toBe(JSON.stringify(b));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBe(a.length);
        expect(generator.next().done).toBe(true);
    });
});
