/**
 * maximum-agreement-subtree.test.ts - Brute-force subset oracle over induced
 * subtree shapes, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./maximum-agreement-subtree";
import type { VisualFrame } from "@/types";

type TreeShape = { parentMap: Record<string, string | null>; ids: string[] };

function checkFrames(frames: VisualFrame[], expectCoverage = true): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("tree");
        expect(frame.entities.every((entity) => entity.type === "node")).toBe(true);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    if (!expectCoverage) return;
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

function childrenOf(shape: TreeShape): { children: Map<string, string[]>; roots: string[] } {
    const children = new Map<string, string[]>(shape.ids.map((id) => [id, []]));
    for (const id of shape.ids) {
        const parent = shape.parentMap[id] ?? null;
        if (parent !== null && children.has(parent)) children.get(parent)?.push(id);
    }
    return { children, roots: shape.ids.filter((id) => (shape.parentMap[id] ?? null) === null) };
}

/** Canonical shape induced by a leaf subset, with unary nodes suppressed. */
function induced(shape: TreeShape, subset: Set<string>): string {
    const { children, roots } = childrenOf(shape);
    const walk = (id: string): string | null => {
        const kids = children.get(id) ?? [];
        if (kids.length === 0) return subset.has(id) ? id : null;
        const parts = kids.map(walk).filter((part): part is string => part !== null);
        if (parts.length === 0) return null;
        if (parts.length === 1) return parts[0];
        return `(${parts.sort().join(",")})`;
    };
    return roots
        .map(walk)
        .filter((part): part is string => part !== null)
        .sort()
        .join("");
}

function leavesOf(shape: TreeShape): string[] {
    const parents = new Set(Object.values(shape.parentMap).filter((p): p is string => p !== null));
    return shape.ids.filter((id) => !parents.has(id)).sort();
}

/** Independent oracle: try every subset of shared leaves. */
function oracleMast(first: TreeShape, second: TreeShape): number {
    const shared = leavesOf(first).filter((leaf) => leavesOf(second).includes(leaf));
    let best = 0;
    for (let mask = 1; mask < 1 << shared.length; mask += 1) {
        const subset = new Set(shared.filter((_, index) => (mask >> index) & 1));
        if (induced(first, subset) === induced(second, subset)) best = Math.max(best, subset.size);
    }
    return best;
}

const CASES: Array<{ first: TreeShape; second: TreeShape }> = [
    {
        first: (mod.defaultInput as { first: TreeShape }).first,
        second: (mod.defaultInput as { second: TreeShape }).second,
    },
    {
        first: { parentMap: { B: "A", C: "A" }, ids: ["A", "B", "C"] },
        second: { parentMap: { B: "A", C: "A" }, ids: ["A", "B", "C"] },
    },
    {
        first: { parentMap: { B: "A" }, ids: ["A", "B"] },
        second: { parentMap: { C: "A" }, ids: ["A", "C"] },
    },
    {
        first: { parentMap: { X: "R", A: "X", B: "X" }, ids: ["R", "X", "A", "B"] },
        second: { parentMap: { Y: "R", A: "Y", B: "Y" }, ids: ["R", "Y", "A", "B"] },
    },
    {
        first: { parentMap: { X: "R", Y: "R", Z: "R" }, ids: ["R", "X", "Y", "Z"] },
        second: { parentMap: { Z: "R", X: "R", Y: "R" }, ids: ["R", "Z", "X", "Y"] },
    },
];

describe("Maximum Agreement Subtree", () => {
    it("matches the subset oracle on every case", () => {
        for (const testCase of CASES) {
            const expected = oracleMast(testCase.first, testCase.second);
            const frames = [...mod.run({ first: testCase.first, second: testCase.second })];
            checkFrames(frames, false);
            const meta = frames[frames.length - 1]?.meta ?? {};
            expect(meta["size"]).toBe(expected);
            const agreed = new Set((meta["agreed"] as string[]) ?? []);
            expect(agreed.size).toBe(expected);
            if (expected > 0) {
                expect(induced(testCase.first, agreed)).toBe(induced(testCase.second, agreed));
            }
        }
    });

    it("keeps the default run fully covered by frames", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("handles empty trees without throwing", () => {
        const frames = [
            ...mod.run({ first: { parentMap: {}, ids: [] }, second: { parentMap: {}, ids: [] } }),
        ];
        checkFrames(frames, false);
        expect(frames[frames.length - 1]?.meta["size"]).toBe(0);
    });

    it("is deterministic and terminates", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
