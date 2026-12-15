/**
 * demand-paging.test.ts - Independent queue/timestamp simulators for FIFO and
 * LRU, plus page-table consistency, frame shape, line coverage, determinism,
 * and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./demand-paging";

interface Task {
    references: number[];
    frameCount: number;
    policy: "FIFO" | "LRU";
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function simulate(references: number[], frameCount: number, policy: "FIFO" | "LRU"): { faults: number; frames: number[] } {
    const slots: number[] = Array.from({ length: frameCount }, () => -1);
    const queue: number[] = [];
    const lastUse = new Map<number, number>();
    let faults = 0;
    references.forEach((page, tick) => {
        if (slots.includes(page)) {
            lastUse.set(page, tick);
            return;
        }
        faults += 1;
        const free = slots.indexOf(-1);
        if (free >= 0) {
            slots[free] = page;
            if (policy === "FIFO") queue.push(page);
        } else if (policy === "FIFO") {
            const victim = queue.shift() as number;
            slots[slots.indexOf(victim)] = page;
            queue.push(page);
            lastUse.delete(victim);
        } else {
            let victim = slots[0] as number;
            for (const candidate of slots) if ((lastUse.get(candidate) ?? -1) < (lastUse.get(victim) ?? -1)) victim = candidate;
            slots[slots.indexOf(victim)] = page;
            lastUse.delete(victim);
        }
        lastUse.set(page, tick);
    });
    return { faults, frames: slots };
}

function checkFrames(frames: VisualFrame[], frameCount: number): Set<number> {
    const lines = new Set<number>();
    const code = mod.pseudocode ?? [];
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities).toHaveLength(frameCount * 2);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.meta["rows"]).toBe(2);
        expect(frame.meta["cols"]).toBe(frameCount);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        lines.add(frame.codeLineNumber as number);
    });
    return lines;
}

describe("Demand Paging", () => {
    const input = mod.defaultInput as Task;

    it("matches the independent FIFO simulator", () => {
        const frames = collect();
        checkFrames(frames, input.frameCount);
        const expected = simulate(input.references, input.frameCount, "FIFO");
        const last = frames.at(-1)!;
        expect(last.meta["faults"]).toBe(expected.faults);
        expect(last.meta["frames"]).toEqual(expected.frames);
    });

    it("matches the independent LRU simulator", () => {
        const task = { ...input, policy: "LRU" as const };
        const frames = collect(task);
        const expected = simulate(task.references, task.frameCount, "LRU");
        const last = frames.at(-1)!;
        expect(last.meta["faults"]).toBe(expected.faults);
        expect(last.meta["frames"]).toEqual(expected.frames);
    });

    it("keeps the page table and frames in bijection at every step", () => {
        for (const frame of collect()) {
            const table = frame.meta["pageTable"] as Record<string, number>;
            const resident = frame.meta["frames"] as number[];
            const mapped = Object.keys(table).map((page) => resident[table[page] as number]);
            expect(mapped.sort()).toEqual(Object.keys(table).map(Number).sort());
            const live = resident.filter((value) => value >= 0);
            expect(new Set(live).size).toBe(live.length);
        }
    });

    it("never faults when every page fits", () => {
        const last = collect({ references: [0, 1, 0, 1, 0], frameCount: 4, policy: "FIFO" }).at(-1)!;
        expect(last.meta["faults"]).toBe(2);
        expect(last.meta["hits"]).toBe(3);
    });

    it("emits well-formed frames covering every pseudocode line", () => {
        const lines = checkFrames(collect(), input.frameCount);
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, index) => index));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
