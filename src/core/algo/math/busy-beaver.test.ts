/** busy-beaver.test.ts - Known BB(2), champion replay, frame shape, determinism, termination. */

import { describe, expect, it } from "vitest";
import mod from "./busy-beaver";
import type { VisualFrame } from "@/types";

interface ParsedRule {
    write: number;
    move: number;
    next: number;
}

function parseRule(text: string): ParsedRule {
    const match = /^(\d+)\/(\d+)->w(\d)([LR])q(\d+)$/.exec(text);
    if (!match) throw new Error(`bad rule ${text}`);
    return {
        write: Number(match[3]),
        move: match[4] === "L" ? -1 : 1,
        next: Number(match[5]),
    };
}

/** Independent replay with a sparse array tape and an explicit halt check. */
function replay(
    rules: ParsedRule[],
    states: number,
    maxSteps: number,
): { halted: boolean; ones: number; steps: number } {
    const tape = new Map<number, number>();
    let head = 0;
    let state = 0;
    for (let step = 0; step < maxSteps; step += 1) {
        if (state >= states)
            return {
                halted: true,
                ones: [...tape.values()].filter((v) => v === 1).length,
                steps: step,
            };
        const symbol = tape.get(head) ?? 0;
        const rule = rules[state * 2 + symbol] as ParsedRule;
        if (rule.write === 1) tape.set(head, 1);
        else tape.delete(head);
        head += rule.move;
        state = rule.next;
    }
    return {
        halted: state >= states,
        ones: [...tape.values()].filter((v) => v === 1).length,
        steps: maxSteps,
    };
}

function drain(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

function checkFrames(frames: VisualFrame[]): void {
    const lines = mod.pseudocode ?? [];
    const seen = new Set<number>();
    expect(frames.length).toBeGreaterThan(1);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.entities.every((e) => e.type === "bar")).toBe(true);
        expect(new Set(frame.entities.map((e) => e.id)).size).toBe(frame.entities.length);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines.length);
        seen.add(frame.codeLineNumber as number);
    });
    for (let i = 0; i < lines.length; i += 1) expect(seen.has(i)).toBe(true);
}

describe("Busy Beaver Search", () => {
    it("finds the known two-state champion with four ones", () => {
        const frames = drain(mod.defaultInput);
        checkFrames(frames);
        const final = frames[frames.length - 1]!;
        expect(final.meta["championOnes"]).toBe(4);
        expect(final.meta["championIndex"]).toBeGreaterThanOrEqual(0);
        expect(final.meta["machinesChecked"]).toBe(final.meta["totalMachines"]);
        expect(final.meta["halted"] as number).toBeGreaterThan(0);
    });

    it("the champion rule table replays to the reported tape", () => {
        const input = { states: 2, maxSteps: 32 };
        const final = drain(input).at(-1)!;
        const rules = (final.meta["championRules"] as string[]).map(parseRule);
        expect(rules).toHaveLength(4);
        const replayed = replay(rules, 2, input.maxSteps);
        expect(replayed.halted).toBe(true);
        expect(replayed.ones).toBe(final.meta["championOnes"]);
        expect(replayed.steps).toBe(final.meta["championSteps"]);
    });

    it("a one-state search is small enough to enumerate by hand", () => {
        const final = drain({ states: 1, maxSteps: 16 }).at(-1)!;
        expect(final.meta["totalMachines"]).toBe(64);
        expect(final.meta["machinesChecked"]).toBe(64);
        expect(final.meta["championOnes"]).toBe(1);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain(mod.defaultInput))).toBe(
            JSON.stringify(drain(mod.defaultInput)),
        );
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
