/**
 * linear-scan-register-allocation.test.ts - Brute-force minimum-spill oracle,
 * assignment validity, frame shape, line coverage, determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./linear-scan-register-allocation";
import type { VisualFrame } from "@/types";

interface Interval {
    name: string;
    start: number;
    end: number;
}
interface Input {
    k: number;
    intervals: Interval[];
}

const input = mod.defaultInput as Input;

function overlaps(a: Interval, b: Interval): boolean {
    return a.start < b.end && b.start < a.end;
}

/** Exhaustive assignment of each interval to a register or a spill. */
function minimumSpills({ k, intervals }: Input): number {
    let best = Number.POSITIVE_INFINITY;
    const choice: number[] = Array.from({ length: intervals.length }, () => -1);
    const recurse = (index: number): void => {
        if (index === intervals.length) {
            let spills = 0;
            for (const c of choice) if (c === -1) spills += 1;
            if (spills >= best) return;
            for (let i = 0; i < intervals.length; i += 1) {
                for (let j = i + 1; j < intervals.length; j += 1) {
                    if (choice[i] !== -1 && choice[i] === choice[j] && overlaps(intervals[i] as Interval, intervals[j] as Interval)) {
                        return;
                    }
                }
            }
            best = spills;
            return;
        }
        for (let c = -1; c < k; c += 1) {
            choice[index] = c;
            recurse(index + 1);
        }
        choice[index] = -1;
    };
    recurse(0);
    return best;
}

function checkAssignment({ k, intervals }: Input, frames: VisualFrame[]): number {
    const final = frames.at(-1);
    const registers = new Map(
        ((final?.meta["registers"] as string[] | undefined) ?? []).map((entry) => {
            const [name, r] = entry.split("=");
            return [name as string, Number(r)] as const;
        }),
    );
    const spilled = new Set((final?.meta["spilled"] as string[] | undefined) ?? []);
    for (const [name, r] of registers) {
        expect(r).toBeGreaterThanOrEqual(0);
        expect(r).toBeLessThan(k);
        expect(spilled.has(name)).toBe(false);
    }
    for (const interval of intervals) {
        expect(registers.has(interval.name) || spilled.has(interval.name)).toBe(true);
    }
    for (let i = 0; i < intervals.length; i += 1) {
        for (let j = i + 1; j < intervals.length; j += 1) {
            const a = intervals[i] as Interval;
            const b = intervals[j] as Interval;
            if (overlaps(a, b) && registers.has(a.name) && registers.has(b.name)) {
                expect(registers.get(a.name)).not.toBe(registers.get(b.name));
            }
        }
    }
    return spilled.size;
}

function drain(data: Input = input): VisualFrame[] {
    return [...mod.run(data)];
}

describe("Linear scan register allocation", () => {
    it("matches the brute-force minimum spill count on the default intervals", () => {
        const frames = drain();
        const spills = checkAssignment(input, frames);
        expect(spills).toBe(minimumSpills(input));
        expect(spills).toBe(2);
        const final = frames.at(-1);
        expect(final?.meta["registers"]).toEqual(["A=0", "C=1", "D=0"]);
    });

    it("allocates everything when registers suffice", () => {
        const data: Input = {
            k: 3,
            intervals: [
                { name: "a", start: 0, end: 2 },
                { name: "b", start: 1, end: 3 },
                { name: "c", start: 2, end: 4 },
            ],
        };
        const frames = drain(data);
        expect(checkAssignment(data, frames)).toBe(minimumSpills(data));
        expect(checkAssignment(data, frames)).toBe(0);
    });

    it("emits well-formed frames and references every pseudocode line", () => {
        const frames = drain();
        const lines = mod.pseudocode ?? [];
        const seen = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBe(input.intervals.length);
            expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
            expect(frame.edges).toEqual([]);
            expect(frame.description.length).toBeGreaterThan(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(lines.length);
            seen.add(frame.codeLineNumber ?? -1);
        });
        expect([...seen].sort((a, b) => a - b)).toEqual([...Array(lines.length).keys()]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(drain())).toBe(JSON.stringify(drain()));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
