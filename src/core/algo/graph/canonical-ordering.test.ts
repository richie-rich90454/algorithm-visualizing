import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import canonical from "./canonical-ordering";

interface Task {
    graph: Record<string, string[]>;
    outer: string[];
}

function collect(input: unknown): VisualFrame[] {
    return [...canonical.run(input)];
}

/** Replay the emitted order and check it satisfies the canonical ordering definition. */
function validOrder(task: Task): boolean {
    const last = collect(task).at(-1) as VisualFrame;
    if (last.meta.complete !== true) {
        return false;
    }
    const sequence = String(last.meta.order).split(" ");
    const vertices = Object.keys(task.graph);
    if (sequence.length !== vertices.length || new Set(sequence).size !== vertices.length) {
        return false;
    }
    if (sequence.slice(0, 3).join(",") !== task.outer.join(",")) {
        return false;
    }

    const cycle = [...task.outer];
    const placed = new Set(cycle);
    for (let k = 3; k < sequence.length; k += 1) {
        const vertex = sequence[k] as string;
        if (placed.has(vertex)) {
            return false;
        }
        const onCycle = cycle.filter((id) => (task.graph[vertex] ?? []).includes(id));
        if (onCycle.length < 2) {
            return false;
        }
        const indices = onCycle.map((id) => cycle.indexOf(id)).sort((a, b) => a - b);
        const size = indices.length;
        const gaps: number[] = [];
        for (let i = 0; i < size; i += 1) {
            const from = indices[i] as number;
            const to = indices[(i + 1) % size] as number;
            const distance = i === size - 1 ? to + cycle.length - from : to - from;
            if (distance > 1) gaps.push(i);
        }
        if (!(size === cycle.length || gaps.length === 1)) {
            return false;
        }
        if (size === cycle.length) {
            cycle.splice(1, cycle.length - 2, vertex);
        } else {
            const gapAt = gaps[0] as number;
            const start = indices[(gapAt + 1) % size] as number;
            const end = indices[gapAt] as number;
            if (start > 0) {
                const rotated = [...cycle.slice(start), ...cycle.slice(0, start)];
                cycle.length = 0;
                cycle.push(...rotated);
            }
            const last = (end - start + cycle.length) % cycle.length;
            cycle.splice(1, last - 1, vertex);
        }
        placed.add(vertex);
    }
    return true;
}

describe("Canonical Ordering", () => {
    it("produces a valid canonical order on the default triangulation", () => {
        expect(validOrder(canonical.defaultInput as Task)).toBe(true);
        const last = collect(canonical.defaultInput).at(-1) as VisualFrame;
        expect(last.meta.order).toBe("a b c d e");
    });

    it("produces a valid canonical order on K4 and a larger stacked triangulation", () => {
        const k4: Task = {
            graph: {
                a: ["b", "c", "d"],
                b: ["a", "c", "d"],
                c: ["a", "b", "d"],
                d: ["a", "b", "c"],
            },
            outer: ["a", "b", "c"],
        };
        const stacked: Task = {
            graph: {
                a: ["b", "f", "e", "d", "c"],
                b: ["a", "f", "e", "d", "c"],
                c: ["a", "d", "b"],
                d: ["a", "e", "b", "c"],
                e: ["a", "f", "d", "b"],
                f: ["a", "e", "b"],
            },
            outer: ["a", "b", "c"],
        };
        for (const task of [k4, stacked]) {
            expect(validOrder(task)).toBe(true);
        }
    });

    it("splices a vertex whose neighbors wrap around the cycle", () => {
        const wrap: Task = {
            graph: {
                a: ["b", "c", "x"],
                b: ["a", "c"],
                c: ["a", "b", "x"],
                x: ["a", "c"],
            },
            outer: ["a", "b", "c"],
        };
        expect(validOrder(wrap)).toBe(true);
        const last = collect(wrap).at(-1) as VisualFrame;
        expect(last.meta.complete).toBe(true);
    });

    it("reports failure without throwing when no canonical ordering exists", () => {
        const task: Task = {
            graph: { a: ["b"], b: ["a", "c"], c: ["b", "d"], d: ["c"] },
            outer: ["a", "b", "c"],
        };
        expect(() => collect(task)).not.toThrow();
        const last = collect(task).at(-1) as VisualFrame;
        expect(last.meta.complete).toBe(false);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = collect(canonical.defaultInput);
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(canonical.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect(frames.length).toBeGreaterThan(1);
        expect(lines.size).toBe(canonical.pseudocode!.length);
    });

    it("terminates and is deterministic", () => {
        const first = collect(canonical.defaultInput);
        expect(first.length).toBeLessThan(100);
        expect(JSON.stringify(first)).toBe(JSON.stringify(collect(canonical.defaultInput)));
    });
});
