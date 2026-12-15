/**
 * hypohamiltonian.test.ts - Independent subset-DP oracle, frame shape, and
 * determinism checks for the Hypohamiltonian Graph Test on the Petersen graph.
 */

import { describe, expect, it } from "vitest";
import mod from "./hypohamiltonian";

const VERTICES = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];
const EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["B", "C"],
    ["C", "D"],
    ["D", "E"],
    ["E", "A"],
    ["A", "F"],
    ["B", "G"],
    ["C", "H"],
    ["D", "I"],
    ["E", "J"],
    ["F", "H"],
    ["H", "J"],
    ["J", "G"],
    ["G", "I"],
    ["I", "F"],
];

const NEIGHBORS = new Map<string, string[]>(VERTICES.map((v) => [v, []]));
for (const [u, v] of EDGES) {
    NEIGHBORS.get(u)!.push(v);
    NEIGHBORS.get(v)!.push(u);
}

/** Independent oracle: Held-Karp subset DP for a Hamiltonian cycle. */
function hamiltonian(active: string[]): boolean {
    if (active.length < 3) return false;
    const position = new Map(active.map((v, i) => [v, i]));
    const size = active.length;
    const start = 0;
    const reachable = Array.from({ length: 1 << size }, () => new Array<boolean>(size).fill(false));
    reachable[1 << start]![start] = true;
    for (let mask = 0; mask < 1 << size; mask += 1) {
        if (!(mask & (1 << start))) continue;
        for (let last = 0; last < size; last += 1) {
            if (!reachable[mask]![last]) continue;
            for (const next of NEIGHBORS.get(active[last]!)!) {
                const j = position.get(next)!;
                if (mask & (1 << j)) continue;
                reachable[mask | (1 << j)]![j] = true;
            }
        }
    }
    const full = (1 << size) - 1;
    for (let last = 0; last < size; last += 1) {
        if (last === start) continue;
        if (!reachable[full]![last]) continue;
        if (NEIGHBORS.get(active[last]!)!.includes(active[start]!)) return true;
    }
    return false;
}

/** Independent oracle for the hypohamiltonian property. */
function oracle(): boolean {
    if (hamiltonian(VERTICES)) return false;
    return VERTICES.every((removed) => hamiltonian(VERTICES.filter((v) => v !== removed)));
}

function frames() {
    return [...mod.run(mod.defaultInput)];
}

describe("Hypohamiltonian Graph Test", () => {
    it("emits well-formed graph frames with in-range pseudocode lines", () => {
        const lines = mod.pseudocode!.length;
        const referenced = new Set<number>();
        frames().forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBe(VERTICES.length);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(lines);
            referenced.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        for (let line = 0; line < lines; line += 1) expect(referenced.has(line)).toBe(true);
    });

    it("matches the subset-DP oracle on the Petersen graph", () => {
        expect(oracle()).toBe(true);
        const last = frames().at(-1)!;
        expect(last.meta.hypohamiltonian).toBe(oracle());
    });

    it("terminates and is deterministic", () => {
        const first = frames();
        const second = frames();
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
