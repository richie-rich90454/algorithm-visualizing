import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./formal-concept-analysis";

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
    objects: string[];
    attributes: string[];
    relation: Array<[string, string]>;
}

const TASK = mod.defaultInput as Task;

function collect(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function conceptSet(frames: VisualFrame[]): Set<string> {
    const list = frames.at(-1)?.meta["concepts"] as string[];
    return new Set(list);
}

/**
 * Independent oracle: enumerate every subset of objects, close it twice, and
 * keep the subsets that are already closed.
 */
function bruteForceConcepts(task: Task): Set<string> {
    const has = new Set(task.relation.map(([o, a]) => `${o}|${a}`));
    const intent = (extent: string[]): string[] =>
        task.attributes.filter((a) => extent.every((o) => has.has(`${o}|${a}`)));
    const extent = (intentSet: string[]): string[] =>
        task.objects.filter((o) => intentSet.every((a) => has.has(`${o}|${a}`)));
    const out = new Set<string>();
    const total = 1 << task.objects.length;
    for (let mask = 0; mask < total; mask += 1) {
        const subset = task.objects.filter((_, i) => (mask & (1 << i)) !== 0);
        const closed = extent(intent(subset));
        if (closed.length === subset.length && closed.every((o) => subset.includes(o))) {
            out.add(`${[...subset].sort().join(",")}|${intent(subset).join(",")}`);
        }
    }
    return out;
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

describe("Formal Concept Analysis", () => {
    it("enumerates exactly the closed pairs found by brute force", () => {
        const frames = collect(TASK);
        checkFrames(frames);
        expect(conceptSet(frames)).toEqual(bruteForceConcepts(TASK));
        expect(frames.at(-1)?.meta["conceptCount"]).toBe(bruteForceConcepts(TASK).size);
    });

    it("matches brute force on a second context", () => {
        const task: Task = {
            objects: ["x", "y", "z"],
            attributes: ["p", "q"],
            relation: [
                ["x", "p"],
                ["x", "q"],
                ["y", "p"],
            ],
        };
        const frames = collect(task);
        checkFrames(frames);
        expect(conceptSet(frames)).toEqual(bruteForceConcepts(task));
    });

    it("emits the two trivial concepts when nothing is incident", () => {
        const task: Task = { objects: ["u", "v"], attributes: ["s"], relation: [] };
        expect(conceptSet(collect(task))).toEqual(bruteForceConcepts(task));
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
