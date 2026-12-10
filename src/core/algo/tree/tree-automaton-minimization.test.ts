/**
 * tree-automaton-minimization.test.ts - Language-equivalence oracle over all
 * small binary trees, brute-force distinguishability of the merged blocks,
 * frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./tree-automaton-minimization";
import type { VisualFrame } from "@/types";

type Shape = null | [Shape, Shape];
type Ctx =
    | { hole: "root" }
    | { hole: "left"; sibling: Shape; inner: Ctx }
    | { hole: "right"; sibling: Shape; inner: Ctx };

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

const shapeCache = new Map<number, Shape[]>();
function shapes(internal: number): Shape[] {
    const cached = shapeCache.get(internal);
    if (cached) return cached;
    if (internal === 0) {
        shapeCache.set(0, [null]);
        return [null];
    }
    const out: Shape[] = [];
    for (let left = 0; left < internal; left += 1) {
        for (const a of shapes(left)) {
            for (const b of shapes(internal - 1 - left)) out.push([a, b]);
        }
    }
    shapeCache.set(internal, out);
    return out;
}

function allShapes(limit: number): Shape[] {
    const out: Shape[] = [];
    for (let k = 0; k <= limit; k += 1) out.push(...shapes(k));
    return out;
}

function evaluate(
    shape: Shape,
    leaf: string,
    delta: (a: string, b: string) => string,
): string {
    if (shape === null) return leaf;
    return delta(evaluate(shape[0], leaf, delta), evaluate(shape[1], leaf, delta));
}

function contexts(depth: number): Ctx[] {
    const out: Ctx[] = [{ hole: "root" }];
    if (depth <= 0) return out;
    const inner = contexts(depth - 1);
    const siblings = allShapes(Math.max(0, depth - 1));
    for (const ctx of inner) {
        for (const sibling of siblings) {
            out.push({ hole: "left", sibling, inner: ctx });
            out.push({ hole: "right", sibling, inner: ctx });
        }
    }
    return out;
}

function plug(
    ctx: Ctx,
    state: string,
    delta: (a: string, b: string) => string,
    leaf: string,
): string {
    if (ctx.hole === "root") return state;
    const sibling = evaluate(ctx.sibling, leaf, delta);
    const inner = plug(ctx.inner, state, delta, leaf);
    return ctx.hole === "left" ? delta(inner, sibling) : delta(sibling, inner);
}

interface Minimized {
    delta: (a: string, b: string) => string;
    final: Set<string>;
    leaf: string;
    blocks: string[];
}

function readMinimized(meta: Record<string, unknown>): Minimized {
    const table = new Map<string, string>();
    for (const entry of (meta["minTransitions"] as string[]) ?? []) {
        const [key, value] = entry.split("->");
        if (key !== undefined && value !== undefined) table.set(key, value);
    }
    return {
        delta: (a, b) => table.get(`${a}|${b}`) ?? "b0",
        final: new Set((meta["minFinal"] as string[]) ?? []),
        leaf: String(meta["minLeaf"] ?? "b0"),
        blocks: ((meta["partition"] as string[]) ?? []).map((entry) => entry.split(":")[0] ?? "b0"),
    };
}

describe("Tree Automaton Minimization", () => {
    it("keeps the accepted language over every small binary tree", () => {
        const input = mod.defaultInput as {
            states: string[];
            final: string[];
            leafState: string;
            transitions: Record<string, string>;
        };
        const frames = [...mod.run(input)];
        checkFrames(frames);
        const meta = frames[frames.length - 1]?.meta ?? {};
        const originalFinal = new Set(input.final);
        const originalDelta = (a: string, b: string): string => input.transitions[`${a}|${b}`] ?? a;
        const minimized = readMinimized(meta);
        const minimizedFinal = minimized.final;
        for (const shape of allShapes(4)) {
            const before = originalFinal.has(evaluate(shape, input.leafState, originalDelta));
            const after = minimizedFinal.has(evaluate(shape, minimized.leaf, minimized.delta));
            expect(after).toBe(before);
        }
        expect(meta["acceptMinimized"]).toBe(meta["acceptOriginal"]);
    });

    it("leaves no two blocks equivalent", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const minimized = readMinimized(frames[frames.length - 1]?.meta ?? {});
        const ctxs = contexts(3);
        for (let a = 0; a < minimized.blocks.length; a += 1) {
            for (let b = a + 1; b < minimized.blocks.length; b += 1) {
                const left = minimized.blocks[a] ?? "b0";
                const right = minimized.blocks[b] ?? "b0";
                const distinguished = ctxs.some((ctx) => {
                    const acceptLeft = minimized.final.has(plug(ctx, left, minimized.delta, minimized.leaf));
                    const acceptRight = minimized.final.has(plug(ctx, right, minimized.delta, minimized.leaf));
                    return acceptLeft !== acceptRight;
                });
                expect(distinguished).toBe(true);
            }
        }
    });

    it("merges the duplicate state", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const meta = frames[frames.length - 1]?.meta ?? {};
        const blockOf = new Map(
            ((meta["blockOf"] as string[]) ?? []).map((entry) => {
                const [state, block] = entry.split(":");
                return [state ?? "", block ?? ""] as const;
            }),
        );
        expect(blockOf.get("q1")).toBe(blockOf.get("q3"));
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
