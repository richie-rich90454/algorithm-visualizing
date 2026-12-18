/**
 * split-decomposition.test.ts - checks the split family against an oracle.
 */

import { describe, expect, it } from "vitest";
import module from "./split-decomposition";

interface Frame {
    stepNumber: number;
    entities: Array<{ id: string; state: string }>;
    edges: Array<{ id: string; sourceId: string; targetId: string }>;
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const ADJ: Record<string, string[]> = {
    A: ["B", "D"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["A", "C"],
};
const VERTICES = ["A", "B", "C", "D"];

function frames(): Frame[] {
    return [...module.run(module.defaultInput)] as unknown as Frame[];
}

function adjacent(u: string, v: string): boolean {
    return (ADJ[u] ?? []).includes(v);
}

/** Independent oracle: every unordered bipartition, canonicalized by sorting sides. */
function oracleNontrivial(): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (let mask = 1; mask < (1 << VERTICES.length) - 1; mask += 1) {
        const a = VERTICES.filter((_, i) => (mask & (1 << i)) !== 0).sort();
        const b = VERTICES.filter((_, i) => (mask & (1 << i)) === 0).sort();
        if (a.length < 2 || b.length < 2) continue;
        const key = [a.join(""), b.join("")].sort().join("|");
        if (seen.has(key)) continue;
        seen.add(key);
        let cross = 0;
        for (const u of a) for (const v of b) if (adjacent(u, v)) cross += 1;
        if (cross === 0 || cross === a.length * b.length) {
            out.push(`${a.join("")}|${b.join("")}`);
        }
    }
    return out.sort();
}

describe("SplitDecomposition", () => {
    it("matches the independent split oracle", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        const expected = oracleNontrivial();
        expect(last.meta.nontrivial).toEqual(expected);
        expect(last.meta.prime).toBe(expected.length === 0);
        expect(expected).toEqual(["AC|BD"]);
    });

    it("records only genuine splits", () => {
        const all = frames();
        const last = all[all.length - 1] as Frame;
        for (const entry of last.meta.nontrivial as string[]) {
            const [a, b] = entry.split("|") as [string, string];
            let cross = 0;
            for (const u of a) for (const v of b) if (adjacent(u, v)) cross += 1;
            expect(cross === 0 || cross === a.length * b.length).toBe(true);
        }
    });

    it("emits well-shaped frames with in-range pseudocode lines", () => {
        const lines = module.pseudocode?.length ?? 0;
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines);
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (module.pseudocode?.length ?? 0); line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
