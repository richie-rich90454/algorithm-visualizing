/**
 * serial-dictatorship-allocation.test.ts – Independent simulation and frame checks.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import serialDictatorship from "./serial-dictatorship-allocation";

interface Task {
    agents: string[];
    items: string[];
    preferences: Record<string, string[]>;
    priority: string[];
}

const task = serialDictatorship.defaultInput as Task;

/** Independent re-implementation of the mechanism, written from the definition. */
function oracle(input: Task): Map<string, string> {
    const pool = new Set(input.items);
    const result = new Map<string, string>();
    for (const agent of input.priority) {
        const pick = (input.preferences[agent] ?? []).find((item) => pool.has(item));
        if (pick !== undefined) {
            result.set(agent, pick);
            pool.delete(pick);
        }
    }
    return result;
}

/** Drain the generator, failing loudly if it never stops. */
function drain(): VisualFrame[] {
    const frames: VisualFrame[] = [];
    for (const frame of serialDictatorship.run(serialDictatorship.defaultInput)) {
        frames.push(frame);
        if (frames.length > 5000) {
            throw new Error("generator did not terminate");
        }
    }
    return frames;
}

describe("SerialDictatorship", () => {
    it("matches the independent simulation", () => {
        const frames = drain();
        const final = frames[frames.length - 1] as VisualFrame;
        const expected = [...oracle(task)]
            .map(([agent, item]) => `${agent}→${item}`)
            .join(", ");
        expect(final.meta.allocation).toBe(expected);
        expect(final.meta.assigned).toBe(oracle(task).size);
    });

    it("never assigns an item twice", () => {
        const frames = drain();
        const final = frames[frames.length - 1] as VisualFrame;
        const allocation = String(final.meta.allocation);
        const items = allocation
            .split(",")
            .map((part) => part.trim())
            .filter(Boolean)
            .map((part) => part.split("→")[1]);
        expect(new Set(items).size).toBe(items.length);
    });

    it("emits well-formed frames with sequential step numbers", () => {
        const frames = drain();
        expect(frames.length).toBeGreaterThan(1);
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(Array.isArray(frame.entities)).toBe(true);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.layout).toBe("graph");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(6);
        });
    });

    it("terminates and is deterministic", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
    });
});
