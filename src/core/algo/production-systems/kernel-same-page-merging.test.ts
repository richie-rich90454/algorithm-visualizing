/**
 * kernel-same-page-merging.test.ts - Independent merge oracle, copy-on-write,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./kernel-same-page-merging";
import type { VisualFrame } from "@/types";

const PAGE_KIB = 4;

function reference(contents: string[], writes: number[]) {
    const canonical = contents.map((_, index) => index);
    const refs = contents.map(() => 0);
    const table = new Map<string, number>();
    let merged = 0;
    contents.forEach((content, index) => {
        const existing = table.get(content);
        if (existing !== undefined) {
            canonical[index] = existing;
            refs[existing] += 1;
            merged += 1;
        } else {
            table.set(content, index);
            refs[index] = 1;
        }
    });
    let broken = 0;
    for (const index of writes) {
        const owner = canonical[index]!;
        if (owner !== index) {
            refs[owner] -= 1;
            canonical[index] = index;
            refs[index] = 1;
            broken += 1;
        }
    }
    return { canonical, refs, merged, broken, savedKiB: (merged - broken) * PAGE_KIB };
}

function framesFor(input: unknown): VisualFrame[] {
    return [...mod.run(input)] as VisualFrame[];
}

function checkFrames(frames: VisualFrame[], pages: number, requireAllLines = false): void {
    expect(frames.length).toBeGreaterThan(2);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities.length).toBe(pages * 3);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
    });
    if (requireAllLines) {
        const used = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(used.size).toBe(mod.pseudocode?.length ?? 0);
    }
}

describe("Kernel same-page merging", () => {
    it("matches an independent merge and reference-count oracle", () => {
        const cases: Array<{ contents: string[]; writes: number[] }> = [
            { contents: ["alpha", "beta", "alpha", "gamma", "alpha", "beta"], writes: [4] },
            { contents: ["a", "a", "a", "a"], writes: [] },
            { contents: ["a", "b", "c", "d"], writes: [0, 1] },
            { contents: ["x", "y", "x", "x", "y"], writes: [2, 3, 0] },
        ];
        for (const input of cases) {
            const frames = framesFor(input);
            checkFrames(frames, input.contents.length, input.contents.length === 6);
            const final = frames.at(-1)!;
            const expected = reference(input.contents, input.writes);
            expect(final.meta["canonical"]).toEqual(expected.canonical);
            expect(final.meta["refCounts"]).toEqual(expected.refs);
            expect(final.meta["merged"]).toBe(expected.merged);
            expect(final.meta["broken"]).toBe(expected.broken);
            expect(final.meta["savedKiB"]).toBe(expected.savedKiB);
        }
    });

    it("breaks sharing when a shared page is written", () => {
        const frames = framesFor({ contents: ["same", "same", "same"], writes: [2] });
        const final = frames.at(-1)!;
        expect(final.meta["canonical"]).toEqual([0, 0, 2]);
        expect(final.meta["refCounts"]).toEqual([2, 0, 1]);
        const written = final.entities.filter(
            (entity) => entity.metadata["role"] === "canonical" && entity.metadata["page"] === 2,
        );
        expect(written[0]?.label).toBe("self");
    });

    it("never merges pages with different content", () => {
        const final = framesFor({ contents: ["a", "b", "c"], writes: [] }).at(-1)!;
        expect(final.meta["merged"]).toBe(0);
        expect(final.meta["canonical"]).toEqual([0, 1, 2]);
    });

    it("is deterministic across runs", () => {
        const first = framesFor(mod.defaultInput).at(-1)!;
        const second = framesFor(mod.defaultInput).at(-1)!;
        expect(first.meta["canonical"]).toEqual(second.meta["canonical"]);
        expect(first.meta["savedKiB"]).toBe(second.meta["savedKiB"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
