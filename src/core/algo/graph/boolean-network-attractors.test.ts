import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import booleanNetwork from "./boolean-network-attractors";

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

const NODES = [
    { name: "A", inputs: ["B"], table: [1, 0] },
    { name: "B", inputs: ["C"], table: [0, 1] },
    { name: "C", inputs: ["A", "B"], table: [0, 0, 0, 1] },
    { name: "D", inputs: ["D", "A"], table: [0, 1, 1, 0] },
];

/** Independent oracle: walk forward from every state and collect repeated loops. */
function oracle(): Map<string, number> {
    const n = NODES.length;
    const index = new Map(NODES.map((node, i) => [node.name, i]));
    const next = (state: number): number => {
        let result = 0;
        NODES.forEach((node, i) => {
            let idx = 0;
            for (const input of node.inputs) {
                idx = idx * 2 + ((state >> index.get(input)!) & 1);
            }
            result |= (node.table[idx] ?? 0) << i;
        });
        return result;
    };
    const cycles = new Map<string, number[]>();
    const owner = new Map<number, string>();
    for (let start = 0; start < 1 << n; start += 1) {
        const seen = new Map<number, number>();
        const path: number[] = [];
        let state = start;
        while (!seen.has(state) && !owner.has(state)) {
            seen.set(state, path.length);
            path.push(state);
            state = next(state);
        }
        if (seen.has(state)) {
            const cycle = path.slice(seen.get(state)!);
            const minimum = Math.min(...cycle);
            const rotation = cycle.indexOf(minimum);
            const canonical = [...cycle.slice(rotation), ...cycle.slice(0, rotation)];
            const key = canonical.join(",");
            cycles.set(key, canonical);
            for (const value of canonical) owner.set(value, key);
        }
        const reached = owner.get(state);
        if (reached !== undefined) {
            for (const value of path) owner.set(value, reached);
        }
    }
    const basinSizes = new Map<string, number>();
    for (let state = 0; state < 1 << n; state += 1) {
        const key = owner.get(state);
        if (key !== undefined) basinSizes.set(key, (basinSizes.get(key) ?? 0) + 1);
    }
    return basinSizes;
}

let cached: VisualFrame[] | null = null;

function frames(): VisualFrame[] {
    if (cached === null) {
        cached = [...booleanNetwork.run(booleanNetwork.defaultInput)];
    }
    return cached;
}

describe("BooleanNetworkAttractors", () => {
    it("matches the independent successor-walk oracle", () => {
        const expected = oracle();
        const last = frames()[frames().length - 1]!;
        const attractors = last.meta.attractors as string[][];
        const basinSizes = last.meta.basinSizes as number[];
        const actual = new Map<string, number>();
        attractors.forEach((cycle, i) => {
            const states = cycle.map((bits) =>
                Number.parseInt(bits.split("").reverse().join(""), 2),
            );
            const minimum = Math.min(...states);
            const rotation = states.indexOf(minimum);
            const canonical = [...states.slice(rotation), ...states.slice(0, rotation)];
            actual.set(canonical.join(","), basinSizes[i]!);
        });
        expect(actual).toEqual(expected);
    });

    it("every state reaches one of the reported attractors", () => {
        const last = frames()[frames().length - 1]!;
        const next = new Map<number, number>();
        for (const entity of last.entities) {
            next.set(Number(entity.metadata.index), Number(entity.metadata.next));
        }
        const attractorStates = new Set<number>();
        for (const cycle of last.meta.attractors as string[][]) {
            for (const bits of cycle) {
                attractorStates.add(Number.parseInt(bits.split("").reverse().join(""), 2));
            }
        }
        for (const state of next.keys()) {
            let cursor = state;
            const seen = new Set<number>();
            while (!attractorStates.has(cursor) && !seen.has(cursor)) {
                seen.add(cursor);
                cursor = next.get(cursor)!;
            }
            expect(attractorStates.has(cursor)).toBe(true);
        }
    });

    it("emits well-formed graph frames with in-range pseudocode lines", () => {
        const lines = booleanNetwork.pseudocode!.length;
        expect(lines).toBeGreaterThanOrEqual(5);
        expect(lines).toBeLessThanOrEqual(12);
        for (const frame of frames()) {
            expect(frame.entities.length).toBe(16);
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
        for (let line = 0; line < booleanNetwork.pseudocode!.length; line += 1) {
            expect(seen.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = [...booleanNetwork.run(booleanNetwork.defaultInput)];
        const second = [...booleanNetwork.run(booleanNetwork.defaultInput)];
        expect(first.length).toBeGreaterThan(0);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        first.forEach((frame, index) => expect(frame.stepNumber).toBe(index));
    });
});
