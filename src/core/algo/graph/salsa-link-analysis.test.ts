import { describe, expect, it } from "vitest";
import salsa from "./salsa-link-analysis";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

const VERTICES = [0, 1, 2, 3, 4];
const EDGES: Array<[number, number]> = [
    [0, 1],
    [0, 2],
    [1, 2],
    [2, 0],
    [2, 3],
    [3, 2],
    [3, 4],
    [4, 3],
];

/** Independent oracle: one SALSA walk step applied to the reported scores. */
function oneStep(scores: Record<string, number>): Record<string, number> {
    const outgoing = new Map<number, number[]>(VERTICES.map((v) => [v, []]));
    const incoming = new Map<number, number[]>(VERTICES.map((v) => [v, []]));
    for (const [u, v] of EDGES) {
        outgoing.get(u)!.push(v);
        incoming.get(v)!.push(u);
    }
    const next = new Map<number, number>(VERTICES.map((v) => [v, 0]));
    for (const authority of VERTICES) {
        const mass = scores[authority] ?? 0;
        if (mass === 0) continue;
        const inNeighbors = incoming.get(authority)!;
        if (inNeighbors.length === 0) continue;
        const share = mass / inNeighbors.length;
        for (const hub of inNeighbors) {
            const targets = outgoing.get(hub)!;
            for (const target of targets) {
                next.set(target, (next.get(target) ?? 0) + share / targets.length);
            }
        }
    }
    let sum = 0;
    for (const value of next.values()) sum += value;
    const result: Record<string, number> = {};
    for (const v of VERTICES) result[v] = sum > 0 ? (next.get(v) ?? 0) / sum : 0;
    return result;
}

function frames() {
    return [...salsa.run(salsa.defaultInput)];
}

describe("SalsaLinkAnalysis", () => {
    it("reaches a normalized fixed point of the authority walk", () => {
        const all = frames();
        const last = all[all.length - 1]!;
        expect(last.meta.converged).toBe(true);
        const scores = last.meta.scores as Record<string, number>;
        const sum = Object.values(scores).reduce((acc, value) => acc + value, 0);
        expect(sum).toBeCloseTo(1, 6);
        for (const value of Object.values(scores)) expect(value).toBeGreaterThanOrEqual(0);
        const step = oneStep(scores);
        for (const v of VERTICES) {
            expect(scores[v]!).toBeCloseTo(step[v]!, 5);
        }
    });

    it("emits well-formed graph frames with in-range pseudocode lines", () => {
        const lines = salsa.pseudocode!.length;
        expect(lines).toBeGreaterThanOrEqual(5);
        expect(lines).toBeLessThanOrEqual(12);
        for (const frame of frames()) {
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(lines);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(VALID.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID.has(edge.state)).toBe(true);
            }
        }
    });

    it("references every pseudocode line at least once", () => {
        const seen = new Set(frames().map((frame) => frame.codeLineNumber));
        for (let line = 0; line < salsa.pseudocode!.length; line += 1) {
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
