/**
 * space-colonization-branching.test.ts - Structural invariants, segment
 * lengths, termination, determinism, and frame shape.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./space-colonization-branching";

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[], requireAllLines = true): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, index) => {
        expect(f.stepNumber).toBe(index);
        expect(f.layout).toBe("graph");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber ?? -1).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(f.edges)).toBe(true);
        seen.add(f.codeLineNumber ?? -1);
    });
    if (requireAllLines) {
        for (let line = 0; line < pc.length; line += 1) {
            expect(seen.has(line), `line ${line} referenced`).toBe(true);
        }
    }
}

function branchCount(f: VisualFrame): number {
    return f.entities.filter((e) => e.metadata.kind === "branch").length;
}

function attractorCount(f: VisualFrame): number {
    return f.entities.filter((e) => e.metadata.kind === "attractor").length;
}

describe("Space Colonization Branching", () => {
    it("only grows branches and only removes attractors", () => {
        const fs = frames(mod.defaultInput);
        shapes(fs);
        for (let i = 1; i < fs.length; i += 1) {
            expect(branchCount(fs[i]!)).toBeGreaterThanOrEqual(branchCount(fs[i - 1]!));
            expect(attractorCount(fs[i]!)).toBeLessThanOrEqual(attractorCount(fs[i - 1]!));
        }
        expect(branchCount(fs[fs.length - 1]!)).toBeGreaterThan(1);
    });

    it("every branch segment has exactly the requested step length", () => {
        const input = { ...(mod.defaultInput as object), stepSize: 1.5, maxNodes: 30 };
        const fs = frames(input);
        const stepSize = 1.5;
        for (const f of fs) {
            const byId = new Map(f.entities.filter((e) => e.metadata.kind === "branch").map((e) => [e.id, e]));
            expect(f.edges.length).toBe(Math.max(0, byId.size - 1));
            for (const edge of f.edges) {
                const source = byId.get(edge.sourceId);
                const target = byId.get(edge.targetId);
                expect(source).toBeDefined();
                expect(target).toBeDefined();
                const a = source!.value as number[];
                const b = target!.value as number[];
                const length = Math.hypot((a[0] ?? 0) - (b[0] ?? 0), (a[1] ?? 0) - (b[1] ?? 0));
                expect(length).toBeCloseTo(stepSize, 9);
            }
        }
    });

    it("stops only when attractors are gone or the node budget is full", () => {
        const input = { ...(mod.defaultInput as object), maxNodes: 25 };
        const fs = frames(input);
        const last = fs[fs.length - 1]!;
        const nodes = branchCount(last);
        const remaining = attractorCount(last);
        expect(nodes).toBeLessThanOrEqual(25);
        expect(remaining === 0 || nodes === 25).toBe(true);
        if (remaining === 0) {
            expect(last.meta.done).toBe(true);
        }
    });

    it("handles tiny budgets and empty attractor sets", () => {
        for (const input of [
            { attractors: [[1, 1]], maxNodes: 1 },
            { attractors: [], maxNodes: 10 },
            { attractors: [[100, 100]], influenceRadius: 1, maxNodes: 10 },
        ]) {
            const fs = frames(input);
            shapes(fs, false);
            expect(fs.length).toBeGreaterThan(0);
        }
    });

    it("terminates cleanly and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
