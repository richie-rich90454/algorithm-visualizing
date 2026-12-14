/**
 * spatial-join.test.ts - Independent all-pairs rectangle oracle, output
 * completeness, overlap soundness, frame shape, line coverage, determinism,
 * and termination.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./spatial-join";

interface Rect {
    x: number;
    y: number;
    w: number;
    h: number;
}

interface Input {
    r: Rect[];
    s: Rect[];
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function overlaps(a: Rect, b: Rect): boolean {
    return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Independent oracle: test every cross-relation pair. */
function oracle({ r, s }: Input): string[] {
    const pairs: string[] = [];
    r.forEach((a, i) =>
        s.forEach((b, j) => {
            if (overlaps(a, b)) pairs.push(`R${i}-S${j}`);
        }),
    );
    return pairs.sort();
}

function checkFrames(frames: VisualFrame[], input: Input): void {
    expect(frames.length).toBeGreaterThan(1);
    const code = mod.pseudocode ?? [];
    const used = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.entities.length).toBeGreaterThanOrEqual(input.r.length + input.s.length);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(code.length);
        used.add(frame.codeLineNumber as number);
    });
    expect([...used].sort((a, b) => a - b)).toEqual(code.map((_, index) => index));
}

describe("Spatial join", () => {
    it("matches the all-pairs oracle", () => {
        const input = mod.defaultInput as Input;
        const frames = collect();
        const pairs = (frames.at(-1)!.meta["pairs"] as string[]).slice().sort();
        expect(pairs).toEqual(oracle(input));
        expect(pairs).toHaveLength(5);
        checkFrames(frames, input);
    });

    it("emits only pairs whose rectangles actually overlap", () => {
        const input = mod.defaultInput as Input;
        const pairs = collect().at(-1)!.meta["pairs"] as string[];
        for (const pair of pairs) {
            const [left, right] = pair.split("-") as [string, string];
            const a = input.r[Number(left.slice(1))] as Rect;
            const b = input.s[Number(right.slice(1))] as Rect;
            expect(overlaps(a, b)).toBe(true);
        }
    });

    it("does not join rectangles that only share an edge", () => {
        const frames = collect({
            r: [{ x: 0, y: 0, w: 2, h: 2 }],
            s: [{ x: 2, y: 0, w: 2, h: 2 }],
        });
        expect(frames.at(-1)!.meta["pairs"]).toEqual([]);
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
