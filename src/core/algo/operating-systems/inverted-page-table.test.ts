/**
 * inverted-page-table.test.ts - Independent map-based translation oracle,
 * hash-slot invariants, fault detection, frame shape, line coverage,
 * determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./inverted-page-table";

interface Mapping {
    pid: number;
    vpn: number;
    frame: number;
}
interface Lookup {
    pid: number;
    vpn: number;
    offset: number;
}
interface Input {
    frames: number;
    offsetBits: number;
    mappings: Mapping[];
    lookups: Lookup[];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

/** Independent translation: a plain map from key to frame. */
function oracle(input: Input): string[] {
    const table = new Map<string, number>();
    for (const mapping of input.mappings) table.set(`${mapping.pid}:${mapping.vpn}`, mapping.frame);
    const mask = (1 << input.offsetBits) - 1;
    return input.lookups.map((lookup) => {
        const frame = table.get(`${lookup.pid}:${lookup.vpn}`);
        const offset = lookup.offset & mask;
        return frame === undefined
            ? `${lookup.pid}:${lookup.vpn}@${offset} -> fault`
            : `${lookup.pid}:${lookup.vpn}@${offset} -> 0x${((frame << input.offsetBits) | offset).toString(16)}`;
    });
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(1);
    const code = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(input.frames * 2);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);
    });
    expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
}

describe("Inverted page table", () => {
    it("matches the independent translation oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = collect();
        expect(frames.at(-1)!.meta["results"]).toEqual(oracle(input));
        expect(frames.at(-1)!.meta["results"]).toEqual([
            "1:5@3 -> 0x13",
            "2:2@10 -> 0x2a",
            "1:9@1 -> fault",
            "3:1@15 -> 0x4f",
        ]);
        checkFrames(frames, input);
    });

    it("keeps every hash slot pointing at the frame that owns the key", () => {
        const last = collect().at(-1)!;
        const table = last.meta["frameTable"] as Array<string | null>;
        const slots = last.meta["slots"] as number[];
        for (const target of slots) {
            if (target < 0) continue;
            expect(table[target]).not.toBeNull();
            expect(slots.filter((value) => value === target)).toHaveLength(1);
        }
        const installed = table.filter((entry) => entry !== null);
        expect(slots.filter((value) => value >= 0)).toHaveLength(installed.length);
    });

    it("reports a fault exactly for a key that is not installed", () => {
        const input = mod.defaultInput as Input;
        const results = collect().at(-1)!.meta["results"] as string[];
        const installed = new Set(input.mappings.map((mapping) => `${mapping.pid}:${mapping.vpn}`));
        input.lookups.forEach((lookup, index) => {
            const faulted = results[index]!.endsWith("fault");
            expect(faulted).toBe(!installed.has(`${lookup.pid}:${lookup.vpn}`));
        });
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
