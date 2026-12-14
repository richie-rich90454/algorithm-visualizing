/**
 * most-vital-edge.test.ts - Checks against an independent min-cut oracle.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mostVitalEdge from "./most-vital-edge";

interface NetworkInput {
    vertices: string[];
    edges: Array<[string, string, number]>;
    source: string;
    sink: string;
}

const INPUT = mostVitalEdge.defaultInput as NetworkInput;

/** Minimum s-t cut by enumerating every vertex subset. Independent of the module. */
function minCut(removed: number): number {
    const { vertices, edges, source, sink } = INPUT;
    const index = new Map(vertices.map((v, i) => [v, i]));
    const s = index.get(source) ?? 0;
    const t = index.get(sink) ?? vertices.length - 1;
    let best = Infinity;
    for (let mask = 0; mask < 1 << vertices.length; mask += 1) {
        if ((mask & (1 << s)) === 0 || (mask & (1 << t)) !== 0) continue;
        let cut = 0;
        edges.forEach(([u, v, w], i) => {
            if (i === removed) return;
            const a = index.get(u);
            const b = index.get(v);
            if (a === undefined || b === undefined) return;
            if ((mask & (1 << a)) !== 0 && (mask & (1 << b)) === 0) cut += w;
        });
        best = Math.min(best, cut);
    }
    return best;
}

function oracle(): { index: number; value: number } {
    let index = -1;
    let value = Infinity;
    for (let i = 0; i < INPUT.edges.length; i += 1) {
        const survivor = minCut(i);
        if (survivor < value) {
            value = survivor;
            index = i;
        }
    }
    return { index, value };
}

function allFrames(): VisualFrame[] {
    return [...mostVitalEdge.run(mostVitalEdge.defaultInput)];
}

describe("Most Vital Edge", () => {
    it("matches the independent min-cut oracle", () => {
        const frames = allFrames();
        const last = frames[frames.length - 1]!;
        const expected = oracle();
        expect(last.meta["baseline"]).toBe(minCut(-1));
        expect(last.meta["mostVitalIndex"]).toBe(expected.index);
        expect(last.meta["survivingFlow"]).toBe(expected.value);
        expect(last.meta["flowLost"]).toBe(minCut(-1) - expected.value);
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = allFrames();
        const lineCount = (mostVitalEdge.pseudocode ?? []).length;
        const seen = new Set<number>();
        frames.forEach((frame, i) => {
            expect(frame.stepNumber).toBe(i);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lineCount);
            seen.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lineCount; line += 1) expect(seen.has(line)).toBe(true);
    });

    it("terminates with a finite number of frames", () => {
        let count = 0;
        for (const _ of mostVitalEdge.run(mostVitalEdge.defaultInput)) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(count).toBeLessThan(1000);
    });

    it("is deterministic", () => {
        const first = JSON.stringify(allFrames());
        const second = JSON.stringify(allFrames());
        expect(first).toBe(second);
    });
});
