/**
 * torus-network-routing.test.ts - Independent distance and adjacency oracle,
 * frame shape, pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./torus-network-routing";
import type { VisualFrame } from "@/types";

interface Task {
    width: number;
    height: number;
    source: [number, number];
    target: [number, number];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function distance(task: Task): number {
    const dx = Math.abs(task.source[0] - task.target[0]);
    const dy = Math.abs(task.source[1] - task.target[1]);
    return Math.min(dx, task.width - dx) + Math.min(dy, task.height - dy);
}

function adjacent(task: Task, a: [number, number], b: [number, number]): boolean {
    if (a[0] === b[0]) {
        const d = Math.abs(a[1] - b[1]);
        return task.height > 1 && (d === 1 || d === task.height - 1);
    }
    if (a[1] === b[1]) {
        const d = Math.abs(a[0] - b[0]);
        return task.width > 1 && (d === 1 || d === task.width - 1);
    }
    return false;
}

function parseRoute(frames: VisualFrame[]): Array<[number, number]> {
    const route = frames.at(-1)?.meta["route"] as string[];
    return route.map((entry) => {
        const [x, y] = entry.replace(/[()]/g, "").split(",");
        return [Number(x), Number(y)] as [number, number];
    });
}

describe("Torus Network Routing (XY)", () => {
    it("produces a shortest valid route on several torus sizes", () => {
        const tasks: Task[] = [
            mod.defaultInput as Task,
            { width: 5, height: 3, source: [4, 2], target: [1, 1] },
            { width: 2, height: 2, source: [0, 0], target: [1, 1] },
            { width: 6, height: 6, source: [2, 5], target: [2, 5] },
            { width: 1, height: 1, source: [0, 0], target: [0, 0] },
            { width: 6, height: 1, source: [0, 0], target: [3, 0] },
        ];
        for (const task of tasks) {
            const frames = collect(task);
            const route = parseRoute(frames);
            expect(route[0]).toEqual(task.source);
            expect(route.at(-1)).toEqual(task.target);
            expect(route.length - 1).toBe(distance(task));
            for (let i = 0; i + 1 < route.length; i += 1) {
                expect(
                    adjacent(task, route[i] as [number, number], route[i + 1] as [number, number]),
                ).toBe(true);
            }
            expect(new Set(route.map(([x, y]) => `${x},${y}`)).size).toBe(route.length);
        }
    });

    it("emits well-formed frames that reference every pseudocode line", () => {
        const frames = collect();
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        const referenced = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThan(0);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
            referenced.add(frame.codeLineNumber as number);
        });
        for (let line = 0; line < lines.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("terminates and is deterministic", () => {
        const first = collect();
        const second = collect();
        expect(first.length).toBeGreaterThan(1);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
