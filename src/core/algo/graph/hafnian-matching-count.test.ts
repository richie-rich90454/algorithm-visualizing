/**
 * hafnian-matching-count.test.ts – Checks for the Hafnian subset DP.
 */

import { describe, expect, it } from "vitest";
import module from "./hafnian-matching-count";

interface Frame {
    stepNumber: number;
    entities: unknown[];
    edges: unknown[];
    description: string;
    codeLineNumber?: number;
    layout: string;
    meta: Record<string, unknown>;
}

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "C", "F"],
    B: ["A", "C", "E"],
    C: ["A", "B", "D"],
    D: ["C", "E"],
    E: ["B", "D", "F"],
    F: ["A", "E"],
};

function frames(input: unknown = module.defaultInput): Frame[] {
    return [...module.run(input)] as unknown as Frame[];
}

/** Independent oracle: recursively match the first free vertex with each free neighbor. */
function countPerfectMatchings(graph: Record<string, string[]>): number {
    const vertices = Object.keys(graph);
    const present = new Set(vertices);
    const used = new Set<string>();
    const search = (): number => {
        const v = vertices.find((label) => !used.has(label));
        if (v === undefined) {
            return 1;
        }
        used.add(v);
        let total = 0;
        for (const u of graph[v] ?? []) {
            if (!present.has(u) || used.has(u)) {
                continue;
            }
            used.add(u);
            total += search();
            used.delete(u);
        }
        used.delete(v);
        return total;
    };
    return search();
}

describe("Hafnian Perfect Matching Count", () => {
    it("matches the brute-force matching oracle", () => {
        const last = frames().at(-1) as Frame;
        expect(last.meta.hafnian).toBe(countPerfectMatchings(DEFAULT_GRAPH));
        expect(last.meta.hafnian).toBeGreaterThan(0);
    });

    it("matches the oracle on a second graph", () => {
        const graph = { P: ["Q", "R"], Q: ["P", "R", "S"], R: ["P", "Q"], S: ["Q"] };
        const last = frames({ graph }).at(-1) as Frame;
        expect(last.meta.hafnian).toBe(countPerfectMatchings(graph));
    });

    it("reports zero for an odd number of vertices", () => {
        const graph = { P: ["Q"], Q: ["P", "R"], R: ["Q"] };
        const last = frames({ graph }).at(-1) as Frame;
        expect(last.meta.hafnian).toBe(0);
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
