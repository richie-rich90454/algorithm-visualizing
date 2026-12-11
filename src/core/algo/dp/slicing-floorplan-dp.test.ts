/**
 * slicing-floorplan-dp.test.ts - Exhaustive slicing-tree enumeration
 * cross-check, frame shape, full pseudocode coverage, termination, and
 * determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./slicing-floorplan-dp";

interface Block {
    w: number;
    h: number;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

function orientations(block: Block, rotate: boolean): Block[] {
    if (rotate && block.w !== block.h) {
        return [block, { w: block.h, h: block.w }];
    }
    return [block];
}

/** All bounding boxes of every slicing tree over an ordered block list. */
function shapes(items: Block[], rotate: boolean): Block[] {
    if (items.length === 1) {
        return orientations(items[0] as Block, rotate);
    }
    const out: Block[] = [];
    for (let k = 1; k < items.length; k += 1) {
        const left = shapes(items.slice(0, k), rotate);
        const right = shapes(items.slice(k), rotate);
        for (const l of left) {
            for (const r of right) {
                out.push({ w: l.w + r.w, h: Math.max(l.h, r.h) });
                out.push({ w: Math.max(l.w, r.w), h: l.h + r.h });
            }
        }
    }
    return out;
}

/** Independent oracle: every leaf order, every binary tree, every cut. */
function brute(blocks: Block[], rotate: boolean): number {
    if (blocks.length === 0) {
        return 0;
    }
    let best = Infinity;
    const order = [...blocks];
    const permute = (k: number): void => {
        if (k === order.length) {
            for (const shape of shapes(order, rotate)) {
                best = Math.min(best, shape.w * shape.h);
            }
            return;
        }
        for (let i = k; i < order.length; i += 1) {
            [order[k], order[i]] = [order[i] as Block, order[k] as Block];
            permute(k + 1);
            [order[k], order[i]] = [order[i] as Block, order[k] as Block];
        }
    };
    permute(0);
    return best;
}

function answer(blocks: Block[], rotate = false): number {
    const frames = collect({ blocks, rotate });
    const last = frames[frames.length - 1];
    return Number(last?.meta["bestArea"]);
}

describe("SlicingFloorplanDp", () => {
    const cases: Array<{ blocks: Block[]; rotate: boolean }> = [
        { blocks: (mod.defaultInput as { blocks: Block[] }).blocks, rotate: false },
        { blocks: (mod.defaultInput as { blocks: Block[] }).blocks, rotate: true },
        { blocks: [{ w: 2, h: 3 }, { w: 4, h: 1 }, { w: 1, h: 1 }], rotate: false },
        { blocks: [{ w: 2, h: 3 }, { w: 4, h: 1 }, { w: 1, h: 1 }], rotate: true },
        { blocks: [{ w: 1, h: 1 }, { w: 1, h: 1 }], rotate: false },
        { blocks: [{ w: 3, h: 2 }], rotate: false },
        { blocks: [], rotate: false },
    ];

    it("matches exhaustive slicing-tree enumeration", () => {
        for (const item of cases) {
            expect(answer(item.blocks, item.rotate)).toBe(brute(item.blocks, item.rotate));
        }
    });

    it("emits well-formed grid frames", () => {
        const frames = collect(mod.defaultInput);
        expect(frames.length).toBeGreaterThan(1);
        for (const frame of frames) {
            expect(frame.layout).toBe("grid");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(Array.isArray(frame.edges)).toBe(true);
            expect(frame.description.trim().length).toBeGreaterThanOrEqual(10);
            for (const entity of frame.entities) {
                expect(entity.type).toBe("cell");
                expect(typeof entity.metadata["row"]).toBe("number");
                expect(typeof entity.metadata["col"]).toBe("number");
            }
        }
    });

    it("references every pseudocode line and stays in range", () => {
        const frames = collect(mod.defaultInput);
        const lines = mod.pseudocode ?? [];
        expect(lines.length).toBeGreaterThanOrEqual(5);
        expect(lines.length).toBeLessThanOrEqual(12);
        const seen = new Set<number>();
        for (const frame of frames) {
            const line = frame.codeLineNumber;
            expect(line).toBeTypeOf("number");
            expect(line as number).toBeGreaterThanOrEqual(0);
            expect(line as number).toBeLessThan(lines.length);
            seen.add(line as number);
        }
        expect([...seen].sort((a, b) => a - b)).toEqual(lines.map((_, index) => index));
    });

    it("terminates and is deterministic", () => {
        expect(collect(mod.defaultInput)).toEqual(collect(mod.defaultInput));
    });

    it("carries all seven education fields", () => {
        const education = mod.education;
        expect(education).toBeDefined();
        for (const field of [
            "intuition",
            "invariants",
            "correctness",
            "complexityRationale",
            "uses",
            "references",
            "workedExample",
        ] as const) {
            const value = education?.[field];
            if (Array.isArray(value)) {
                expect(value.length).toBeGreaterThan(0);
            } else {
                expect(String(value ?? "").trim().length).toBeGreaterThan(0);
            }
        }
    });
});
