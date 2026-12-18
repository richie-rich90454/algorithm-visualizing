/**
 * poset-dimension.test.ts - Brute-force realizer check on small posets,
 * known dimensions, frame shape, pseudocode coverage, determinism, and
 * termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./poset-dimension";
import type { VisualFrame } from "@/types";

type Relation = [string, string];

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
        expect(frame.meta).toBeDefined();
    });
}

function closureMap(elements: string[], relations: Relation[]): Map<string, boolean> {
    const index = new Map(elements.map((e, i) => [e, i]));
    const n = elements.length;
    const less = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
    for (const [a, b] of relations) {
        const ia = index.get(a);
        const ib = index.get(b);
        if (ia !== undefined && ib !== undefined && ia !== ib) less[ia][ib] = true;
    }
    for (let k = 0; k < n; k += 1)
        for (let i = 0; i < n; i += 1)
            if (less[i][k]) for (let j = 0; j < n; j += 1) if (less[k][j]) less[i][j] = true;
    const out = new Map<string, boolean>();
    for (let i = 0; i < n; i += 1)
        for (let j = 0; j < n; j += 1) out.set(`${elements[i]}|${elements[j]}`, less[i][j]);
    return out;
}

function allExtensions(elements: string[], relations: Relation[]): string[][] {
    const index = new Map(elements.map((e, i) => [e, i]));
    const n = elements.length;
    const less = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
    for (const [a, b] of relations) {
        const ia = index.get(a);
        const ib = index.get(b);
        if (ia !== undefined && ib !== undefined) less[ia][ib] = true;
    }
    for (let k = 0; k < n; k += 1)
        for (let i = 0; i < n; i += 1)
            if (less[i][k]) for (let j = 0; j < n; j += 1) if (less[k][j]) less[i][j] = true;
    const out: string[][] = [];
    const used = new Array<boolean>(n).fill(false);
    const order: string[] = [];
    const rec = (): void => {
        if (order.length === n) {
            out.push([...order]);
            return;
        }
        for (let v = 0; v < n; v += 1) {
            if (used[v]) continue;
            let ready = true;
            for (let u = 0; u < n; u += 1) if (less[u][v] && !used[u]) ready = false;
            if (!ready) continue;
            used[v] = true;
            order.push(elements[v]);
            rec();
            order.pop();
            used[v] = false;
        }
    };
    rec();
    return out;
}

function intersectionEquals(
    elements: string[],
    closure: Map<string, boolean>,
    realizer: string[][],
): boolean {
    for (let i = 0; i < elements.length; i += 1) {
        for (let j = i + 1; j < elements.length; j += 1) {
            const a = elements[i];
            const b = elements[j];
            const aBeforeB = realizer.every((ext) => ext.indexOf(a) < ext.indexOf(b));
            const bBeforeA = realizer.every((ext) => ext.indexOf(b) < ext.indexOf(a));
            const ab = closure.get(`${a}|${b}`) === true;
            const ba = closure.get(`${b}|${a}`) === true;
            if (ab && !aBeforeB) return false;
            if (ba && !bBeforeA) return false;
            if (!ab && !ba && (aBeforeB || bBeforeA)) return false;
        }
    }
    return true;
}

function bruteDimension(elements: string[], relations: Relation[]): number {
    const closure = closureMap(elements, relations);
    const extensions = allExtensions(elements, relations);
    const choose = (start: number, size: number, picked: string[][]): number => {
        if (picked.length === size) {
            return intersectionEquals(elements, closure, picked) ? size : -1;
        }
        for (let i = start; i < extensions.length; i += 1) {
            picked.push(extensions[i]);
            const result = choose(i + 1, size, picked);
            picked.pop();
            if (result > 0) return result;
        }
        return -1;
    };
    for (let size = 1; size <= extensions.length; size += 1) {
        const result = choose(0, size, []);
        if (result > 0) return result;
    }
    return 0;
}

function parseRealizer(meta: Record<string, unknown> | undefined): string[][] {
    return String(meta?.["realizer"] ?? "")
        .split(";")
        .filter(Boolean)
        .map((ext) => ext.split(">"));
}

describe("Poset Dimension", () => {
    it("matches a brute-force minimum realizer on small posets", () => {
        const cases: Array<{ elements: string[]; lessThan: Relation[] }> = [
            {
                elements: ["x", "y", "z", "w"],
                lessThan: [
                    ["x", "y"],
                    ["z", "w"],
                ],
            },
            {
                elements: ["x", "y", "z", "w"],
                lessThan: [
                    ["x", "y"],
                    ["x", "z"],
                    ["x", "w"],
                ],
            },
            { elements: ["x", "y", "z"], lessThan: [] },
            {
                elements: ["x", "y", "z", "w"],
                lessThan: [
                    ["x", "y"],
                    ["y", "z"],
                    ["z", "w"],
                ],
            },
        ];
        for (const { elements, lessThan } of cases) {
            const frames = [...mod.run({ elements, lessThan })];
            checkFrames(frames);
            const meta = frames[frames.length - 1]?.meta;
            const expected = bruteDimension(elements, lessThan);
            expect(Number(meta?.["dimension"])).toBe(expected);
            const closure = closureMap(elements, lessThan);
            expect(intersectionEquals(elements, closure, parseRealizer(meta))).toBe(true);
        }
    });

    it("gets the standard example dimension right", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const meta = frames[frames.length - 1]?.meta;
        expect(Number(meta?.["dimension"])).toBe(3);
        const elements = (mod.defaultInput as { elements: string[] }).elements;
        const relations = (mod.defaultInput as { lessThan: Relation[] }).lessThan;
        const closure = closureMap(elements, relations);
        expect(intersectionEquals(elements, closure, parseRealizer(meta))).toBe(true);
    });

    it("references every pseudocode line on the default input", () => {
        const lines = new Set([...mod.run(mod.defaultInput)].map((frame) => frame.codeLineNumber));
        expect([...lines].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_v, i) => i),
        );
    });

    it("is deterministic for a fixed input", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("rejects a cyclic relation without throwing", () => {
        const frames = [
            ...mod.run({
                elements: ["a", "b"],
                lessThan: [
                    ["a", "b"],
                    ["b", "a"],
                ],
            }),
        ];
        expect(frames.length).toBe(2);
        expect(frames[1]?.meta["valid"]).toBe(false);
    });
});
