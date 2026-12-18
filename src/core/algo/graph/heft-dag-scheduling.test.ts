import { describe, expect, it } from "vitest";
import mod from "./heft-dag-scheduling";
import type { VisualFrame } from "@/types";

interface Task {
    id: string;
    cost: number;
}

interface Input {
    tasks: Task[];
    edges: Array<[string, string]>;
    processors: number;
}

interface FrameMeta {
    makespan?: number;
    schedule?: string[];
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

function oracleHeft(input: Input): {
    makespan: number;
    schedule: Map<string, { processor: number; start: number; finish: number }>;
} {
    const ids = input.tasks.map((t) => t.id);
    const cost = new Map(input.tasks.map((t) => [t.id, t.cost]));
    const successors = new Map<string, string[]>(ids.map((id) => [id, []]));
    const predecessors = new Map<string, string[]>(ids.map((id) => [id, []]));
    for (const [a, b] of input.edges) {
        successors.get(a)!.push(b);
        predecessors.get(b)!.push(a);
    }
    const rank = new Map<string, number>();
    const visit = (u: string): number => {
        const cached = rank.get(u);
        if (cached !== undefined) return cached;
        let best = 0;
        for (const v of successors.get(u)!) best = Math.max(best, visit(v));
        const value = cost.get(u)! + best;
        rank.set(u, value);
        return value;
    };
    for (const id of ids) visit(id);
    const order = [...ids].sort((a, b) => rank.get(b)! - rank.get(a)! || a.localeCompare(b));
    const availability = new Array<number>(input.processors).fill(0);
    const schedule = new Map<string, { processor: number; start: number; finish: number }>();
    for (const u of order) {
        let chosen = 0;
        let chosenStart = 0;
        let chosenFinish = Number.POSITIVE_INFINITY;
        for (let p = 0; p < input.processors; p += 1) {
            let start = availability[p]!;
            for (const pred of predecessors.get(u)!)
                start = Math.max(start, schedule.get(pred)!.finish);
            const finish = start + cost.get(u)!;
            if (finish < chosenFinish) {
                chosenFinish = finish;
                chosenStart = start;
                chosen = p;
            }
        }
        schedule.set(u, { processor: chosen, start: chosenStart, finish: chosenFinish });
        availability[chosen] = chosenFinish;
    }
    const makespan = Math.max(...[...schedule.values()].map((entry) => entry.finish));
    return { makespan, schedule };
}

describe("HEFT List Scheduling", () => {
    it("matches an independent HEFT oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        const expected = oracleHeft(input);
        expect(meta.makespan).toBe(expected.makespan);
        const actual = new Map<string, { processor: number; start: number; finish: number }>();
        for (const entry of meta.schedule ?? []) {
            const match = /^(\w+)@(\d+):(\d+)-(\d+)$/.exec(entry);
            expect(match).not.toBeNull();
            actual.set(match![1]!, {
                processor: Number(match![2]),
                start: Number(match![3]),
                finish: Number(match![4]),
            });
        }
        expect(actual.size).toBe(expected.schedule.size);
        for (const [id, value] of expected.schedule) {
            expect(actual.get(id)).toEqual(value);
        }
    });

    it("produces a precedence-safe, non-overlapping schedule", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        const meta = frames[frames.length - 1]!.meta as FrameMeta;
        const schedule = new Map<string, { processor: number; start: number; finish: number }>();
        for (const entry of meta.schedule ?? []) {
            const [id, rest] = entry.split("@");
            const [processor, times] = rest!.split(":");
            const [start, finish] = times!.split("-").map(Number);
            schedule.set(id!, { processor: Number(processor), start: start!, finish: finish! });
        }
        expect(schedule.size).toBe(input.tasks.length);
        for (const [a, b] of input.edges) {
            expect(schedule.get(b)!.start).toBeGreaterThanOrEqual(schedule.get(a)!.finish);
        }
        for (const x of schedule.values()) {
            for (const y of schedule.values()) {
                if (x === y || x.processor !== y.processor) continue;
                const overlap = x.start < y.finish && y.start < x.finish;
                expect(overlap).toBe(false);
            }
        }
        expect(meta.makespan).toBe(
            Math.max(...[...schedule.values()].map((entry) => entry.finish)),
        );
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
