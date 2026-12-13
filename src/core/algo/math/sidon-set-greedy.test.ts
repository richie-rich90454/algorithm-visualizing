/** Independent greedy oracle, Sidon property, frame shape, determinism, termination. */
import { describe, expect, it } from "vitest";
import mod from "./sidon-set-greedy";
import type { VisualFrame } from "@/types";

function checkFrames(frames: VisualFrame[], coverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    const lines = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        lines.add(frame.codeLineNumber as number);
    });
    if (coverage) {
        for (let i = 0; i < (mod.pseudocode?.length ?? 0); i += 1) expect(lines.has(i)).toBe(true);
    }
}

/** Independent greedy construction, written from the definition. */
function oracle(limit: number): number[] {
    const chosen: number[] = [];
    const sums = new Set<number>();
    for (let n = 0; n <= limit; n += 1) {
        const candidateSums = [...chosen.map((s) => n + s), n + n];
        if (candidateSums.some((sum) => sums.has(sum))) {
            continue;
        }
        chosen.push(n);
        candidateSums.forEach((sum) => sums.add(sum));
    }
    return chosen;
}

/** True when all pairwise sums a + b with a <= b are distinct. */
function isSidon(set: number[]): boolean {
    const seen = new Set<number>();
    for (let i = 0; i < set.length; i += 1) {
        for (let j = i; j < set.length; j += 1) {
            const sum = (set[i] as number) + (set[j] as number);
            if (seen.has(sum)) {
                return false;
            }
            seen.add(sum);
        }
    }
    return true;
}

describe("Sidon Set (Greedy)", () => {
    it("matches an independent greedy oracle", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const last = frames[frames.length - 1] as VisualFrame;
        const set = last.meta["set"] as number[];
        expect(set).toEqual(oracle(24));
    });

    it("produces a Sidon set", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const set = (frames[frames.length - 1] as VisualFrame).meta["set"] as number[];
        expect(isSidon(set)).toBe(true);
        expect(set).toEqual([0, 1, 3, 7, 12, 20]);
    });

    it("cannot add any excluded candidate without a collision", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const set = (frames[frames.length - 1] as VisualFrame).meta["set"] as number[];
        const chosen = new Set(set);
        const sums = new Set<number>();
        for (let i = 0; i < set.length; i += 1) {
            for (let j = i; j < set.length; j += 1) {
                sums.add((set[i] as number) + (set[j] as number));
            }
        }
        for (let n = 0; n <= 24; n += 1) {
            if (chosen.has(n)) {
                continue;
            }
            const collides = [...set.map((s) => n + s), n + n].some((sum) => sums.has(sum));
            expect(collides).toBe(true);
        }
    });

    it("handles a zero limit", () => {
        const frames = [...mod.run({ limit: 0 })];
        checkFrames(frames, false);
        expect((frames[frames.length - 1] as VisualFrame).meta["set"]).toEqual([0]);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(second.map((f) => f.meta)).toEqual(first.map((f) => f.meta));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
