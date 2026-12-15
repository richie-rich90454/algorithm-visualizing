/**
 * tanglegram-layout.test.ts - Brute-force rotation oracle, frame shape,
 * pseudocode coverage, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import mod from "./tanglegram-layout";

interface TreeSpec {
    root: string;
    children: Record<string, string[]>;
}

interface Input {
    left: TreeSpec;
    right: TreeSpec;
}

function collect(input: unknown) {
    return [...mod.run(input)];
}

function leaves(root: string, children: Map<string, string[]>): string[] {
    const out: string[] = [];
    const walk = (u: string): void => {
        const kids = children.get(u) ?? [];
        if (kids.length === 0) {
            out.push(u);
            return;
        }
        for (const kid of kids) walk(kid);
    };
    walk(root);
    return out;
}

function inversions(a: string[], b: string[]): number {
    const pos = new Map(b.map((leaf, i) => [leaf, i]));
    let count = 0;
    for (let i = 0; i < a.length; i += 1) {
        for (let j = i + 1; j < a.length; j += 1) {
            if ((pos.get(a[i] as string) ?? 0) > (pos.get(a[j] as string) ?? 0)) count += 1;
        }
    }
    return count;
}

/** Independent oracle: try every combination of child swaps. */
function bestCrossings(input: Input): number {
    const leftChildren = new Map(Object.entries(input.left.children));
    const rightChildren = new Map(Object.entries(input.right.children));
    const leftOrder = leaves(input.left.root, leftChildren);
    const internals = [...rightChildren.keys()].filter(
        (key) => (rightChildren.get(key) ?? []).length >= 2,
    );
    let best = Infinity;
    for (let mask = 0; mask < 1 << internals.length; mask += 1) {
        const kids = new Map(
            [...rightChildren].map(([key, value]) => [key, [...value]] as [string, string[]]),
        );
        internals.forEach((key, i) => {
            if ((mask >> i) & 1) kids.set(key, [...(kids.get(key) as string[])].reverse());
        });
        best = Math.min(best, inversions(leftOrder, leaves(input.right.root, kids)));
    }
    return best;
}

describe("TanglegramLayout", () => {
    it("reaches the brute-force minimum number of crossings", () => {
        const input = mod.defaultInput as Input;
        const last = collect(input).at(-1);
        expect(last?.meta["crossings"]).toBe(bestCrossings(input));
        expect(bestCrossings(input)).toBe(0);
    });

    it("produces a permutation of the leaves on each side", () => {
        const input = mod.defaultInput as Input;
        const rightOrder = String(collect(input).at(-1)?.meta["rightOrder"]).split(",");
        expect(rightOrder.slice().sort()).toEqual(["A", "B", "C", "D"]);
    });

    it("emits well-formed point frames covering every pseudocode line", () => {
        const frames = collect(mod.defaultInput);
        const lines = new Set<number>();
        for (const frame of frames) {
            expect(frame.layout).toBe("point");
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode!.length);
            lines.add(frame.codeLineNumber as number);
            const ids = new Set(frame.entities.map((e) => e.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        }
        expect([...lines].sort((a, b) => a - b)).toEqual(mod.pseudocode!.map((_, i) => i));
    });

    it("terminates and is deterministic", () => {
        const first = collect(mod.defaultInput);
        expect(first.length).toBeGreaterThan(0);
        expect(first.length).toBeLessThan(200);
        expect(first).toEqual(collect(mod.defaultInput));
    });
});
