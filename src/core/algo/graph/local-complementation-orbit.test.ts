import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./local-complementation-orbit";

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

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const entity of frame.entities) {
            expect(VALID.has(entity.state)).toBe(true);
        }
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(VALID.has(edge.state)).toBe(true);
        }
    });
}

const edgeSetOf = (frame: VisualFrame): Set<string> => {
    const out = new Set<string>();
    for (const edge of frame.edges) {
        const a = edge.sourceId.replace("node-", "");
        const b = edge.targetId.replace("node-", "");
        out.add(a < b ? `${a}-${b}` : `${b}-${a}`);
    }
    return out;
};

/** Independent local complementation on a plain edge set. */
function complement(edges: Set<string>, vertex: string, labels: string[]): Set<string> {
    const neighbors = labels.filter((label) =>
        edges.has(vertex < label ? `${vertex}-${label}` : `${label}-${vertex}`),
    );
    const next = new Set(edges);
    for (let i = 0; i < neighbors.length; i += 1) {
        for (let j = i + 1; j < neighbors.length; j += 1) {
            const a = neighbors[i]!;
            const b = neighbors[j]!;
            const key = a < b ? `${a}-${b}` : `${b}-${a}`;
            if (next.has(key)) {
                next.delete(key);
            } else {
                next.add(key);
            }
        }
    }
    return next;
}

const keyOf = (edges: Set<string>): string => [...edges].sort().join("|");

function closure(start: Set<string>, labels: string[]): string[] {
    const seen = new Map<string, Set<string>>([[keyOf(start), start]]);
    const queue: Set<string>[] = [start];
    for (let head = 0; head < queue.length; head += 1) {
        const current = queue[head]!;
        for (const vertex of labels) {
            const next = complement(current, vertex, labels);
            const key = keyOf(next);
            if (!seen.has(key)) {
                seen.set(key, next);
                queue.push(next);
            }
        }
    }
    return [...seen.keys()].sort();
}

describe("Local Complementation Orbit", () => {
    it("applies exactly the oracle complementation at each toggled frame", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const labels = ["A", "B", "C", "D", "E"];
        for (let i = 1; i < frames.length; i += 1) {
            const frame = frames[i]!;
            if (frame.codeLineNumber !== 3) {
                continue;
            }
            const before = edgeSetOf(frames[i - 1]!);
            const vertex = String(frame.meta["currentVertex"]);
            expect(vertex.length).toBe(1);
            expect(edgeSetOf(frame)).toEqual(complement(before, vertex, labels));
        }
    });

    it("reports exactly the orbit computed by an independent closure", () => {
        const input = { graph: { A: ["B"], B: ["A", "C"], C: ["B"] }, maxStates: 60 };
        const frames = [...mod.run(input)];
        const final = frames.at(-1)!;
        const reported = (final.meta["orbitEdgeSets"] as string[][])
            .map((edges) => [...edges].sort().join("|"))
            .sort();
        const start = new Set(edgeSetOf(frames[0]!));
        expect(reported).toEqual(closure(start, ["A", "B", "C"]));
        expect(final.meta["orbitSize"]).toBe(reported.length);
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode?.length);
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeLessThan(5000);
        expect(JSON.stringify(first)).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });
});
