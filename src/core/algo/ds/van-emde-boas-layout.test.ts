/**
 * van-emde-boas-layout.test.ts – Independent contiguity verifier for every
 * recursive subtree, plus frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./van-emde-boas-layout";
import type { VisualFrame } from "@/types";

const frames = (input: unknown = mod.defaultInput): VisualFrame[] => [...mod.run(input)];

function subtreeIndices(root: number, height: number): number[] {
    const out: number[] = [];
    for (let depth = 0; depth < height; depth += 1) {
        const first = (root + 1) * 2 ** depth - 1;
        for (let offset = 0; offset < 2 ** depth; offset += 1) {
            out.push(first + offset);
        }
    }
    return out;
}

/** Verify that every recursive subtree is contiguous and starts with its root. */
function verifyLayout(order: number[], total: number): void {
    expect(order.length).toBe(total);
    expect(new Set(order).size).toBe(total);
    const position = new Map<number, number>(order.map((node, index) => [node, index]));
    const height = Math.round(Math.log2(total + 1));
    const check = (root: number, h: number): void => {
        if (h <= 0) {
            return;
        }
        const indices = subtreeIndices(root, h);
        const positions = indices.map((index) => position.get(index) as number);
        const low = Math.min(...positions);
        const high = Math.max(...positions);
        expect(high - low + 1).toBe(2 ** h - 1);
        expect(position.get(root)).toBe(low);
        if (h === 1) {
            return;
        }
        const topHeight = Math.floor(h / 2);
        const bottomHeight = h - topHeight;
        check(root, topHeight);
        for (let index = 0; index < 2 ** topHeight; index += 1) {
            check((root + 1) * 2 ** topHeight - 1 + index, bottomHeight);
        }
    };
    check(0, height);
}

describe("Van Emde Boas Layout", () => {
    const list = frames();
    const last = list[list.length - 1] as VisualFrame;

    it("emits well-formed frames that reference every pseudocode line", () => {
        const lines = new Set<number>();
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("tree");
            const line = frame.codeLineNumber ?? -1;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(line);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
    });

    it("produces a contiguous recursive layout on the default tree", () => {
        const total = Number(last.meta.total);
        const order = String(last.meta.order)
            .split(",")
            .filter(Boolean)
            .map(Number);
        verifyLayout(order, total);
    });

    it("handles a single-node tree", () => {
        const single = frames({ size: 1 });
        const final = single[single.length - 1] as VisualFrame;
        expect(String(final.meta.order)).toBe("0");
        verifyLayout([0], 1);
    });

    it("handles a height-2 tree", () => {
        const small = frames({ size: 3 });
        const final = small[small.length - 1] as VisualFrame;
        const order = String(final.meta.order)
            .split(",")
            .filter(Boolean)
            .map(Number);
        verifyLayout(order, 3);
        expect(order).toEqual([0, 1, 2]);
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(list));
        expect(list.length).toBeGreaterThan(1);
    });
});
