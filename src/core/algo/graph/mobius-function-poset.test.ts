import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./mobius-function-poset";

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

interface Task {
    ids: string[];
    edges: Array<[string, string]>;
}

const TASK = mod.defaultInput as Task;

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function muTable(frames: VisualFrame[]): Record<string, number> {
    return frames.at(-1)?.meta["mu"] as Record<string, number>;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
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

/** Independent oracle: the zeta matrix times the reported mu matrix is the identity. */
function checkInverse(task: Task, mu: Record<string, number>): void {
    const ids = task.ids;
    const leq = (a: string, b: string): boolean => {
        if (a === b) return true;
        const seen = new Set([a]);
        const stack = [a];
        while (stack.length > 0) {
            const u = stack.pop() as string;
            for (const [from, to] of task.edges) {
                if (from === u && !seen.has(to)) {
                    if (to === b) return true;
                    seen.add(to);
                    stack.push(to);
                }
            }
        }
        return false;
    };
    for (const x of ids) {
        for (const y of ids) {
            let value = 0;
            for (const z of ids) {
                if (leq(x, z) && leq(z, y)) {
                    value += mu[`${z}|${y}`] ?? 0;
                }
            }
            expect(value).toBe(x === y ? 1 : 0);
        }
    }
}

describe("Moebius Function of a Poset", () => {
    it("reports values whose zeta product is the identity", () => {
        const frames = collect(TASK);
        checkFrames(frames);
        checkInverse(TASK, muTable(frames));
    });

    it("matches closed forms on chains and Boolean lattices", () => {
        const chain: Task = {
            ids: ["0", "1", "2", "3"],
            edges: [
                ["0", "1"],
                ["1", "2"],
                ["2", "3"],
            ],
        };
        const chainMu = muTable(collect(chain));
        expect(chainMu["0|0"]).toBe(1);
        expect(chainMu["0|1"]).toBe(-1);
        expect(chainMu["0|2"]).toBe(0);
        expect(chainMu["0|3"]).toBe(0);
        expect(chainMu["1|3"]).toBe(0);

        const boolean: Task = {
            ids: ["00", "10", "01", "11"],
            edges: [
                ["00", "10"],
                ["00", "01"],
                ["10", "11"],
                ["01", "11"],
            ],
        };
        const boolMu = muTable(collect(boolean));
        expect(boolMu["00|11"]).toBe(1);
        expect(boolMu["00|10"]).toBe(-1);
        expect(boolMu["10|11"]).toBe(-1);
    });

    it("uses the alternating sign on the diamond interval", () => {
        const mu = muTable(collect(TASK));
        expect(mu["A|B"]).toBe(-1);
        expect(mu["A|C"]).toBe(-1);
        expect(mu["A|D"]).toBe(1);
        expect(mu["B|D"]).toBe(-1);
        expect(mu["C|D"]).toBe(-1);
        checkInverse(TASK, mu);
    });

    it("references every pseudocode line", () => {
        const lines = new Set(collect(TASK).map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode?.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(TASK);
        expect(first.length).toBeLessThan(200);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(TASK)));
    });
});
