/** matroid-union.test.ts - exhaustive two-forest packing oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./matroid-union";
import type { VisualFrame } from "@/types";

const framesOf = (input: unknown): VisualFrame[] => [...mod.run(input)];

const checkFrames = (frames: VisualFrame[], requireAllLines = false): void => {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode?.length ?? 0;
    const referenced = new Set<number>();
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        referenced.add(frame.codeLineNumber as number);
    });
    if (requireAllLines) {
        expect([...referenced].sort((a, b) => a - b)).toEqual(Array.from({ length: lines }, (_, i) => i));
    }
};

const isForest = (edgeIds: number[], edges: Array<[string, string]>): boolean => {
    const parent = new Map<string, string>();
    const find = (x: string): string => {
        if (!parent.has(x)) parent.set(x, x);
        let root = x;
        while ((parent.get(root) ?? root) !== root) root = parent.get(root) ?? root;
        return root;
    };
    for (const e of edgeIds) {
        const [u, v] = edges[e] as [string, string];
        const ru = find(u);
        const rv = find(v);
        if (ru === rv) return false;
        parent.set(ru, rv);
    }
    return true;
};

const bruteUnion = (edges: Array<[string, string]>): number => {
    const m = edges.length;
    let best = 0;
    const total = 3 ** m;
    for (let code = 0; code < total; code += 1) {
        let value = code;
        const first: number[] = [];
        const second: number[] = [];
        for (let e = 0; e < m; e += 1) {
            const choice = value % 3;
            value = Math.floor(value / 3);
            if (choice === 0) first.push(e);
            else if (choice === 1) second.push(e);
        }
        if (isForest(first, edges) && isForest(second, edges)) {
            best = Math.max(best, first.length + second.length);
        }
    }
    return best;
};

describe("Matroid Union", () => {
    it("packs two forests maximally on the default graph", () => {
        const input = mod.defaultInput as { edges: Array<[string, string]> };
        const frames = framesOf(input);
        checkFrames(frames, true);
        expect(frames[frames.length - 1]?.meta["unionSize"]).toBe(bruteUnion(input.edges));
    });

    it("never uses both copies of one element", () => {
        const frames = framesOf(mod.defaultInput);
        const last = frames[frames.length - 1] as VisualFrame;
        const used = new Map<string, number>();
        for (const entity of last.entities) {
            if (entity.state === "sorted") {
                const col = String(entity.metadata["col"]);
                used.set(col, (used.get(col) ?? 0) + 1);
            }
        }
        for (const count of used.values()) expect(count).toBe(1);
    });

    it("matches exhaustive packing on random graphs", () => {
        let seed = 314159;
        const rand = (): number => {
            seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
            return seed / 0x100000000;
        };
        for (let trial = 0; trial < 8; trial += 1) {
            const vertices = ["0", "1", "2", "3", "4"];
            const edges: Array<[string, string]> = [];
            for (let u = 0; u < 5; u += 1) {
                for (let v = u + 1; v < 5; v += 1) {
                    if (rand() < 0.6) edges.push([String(u), String(v)]);
                }
            }
            if (edges.length === 0 || edges.length > 9) continue;
            const frames = framesOf({ vertices, edges });
            checkFrames(frames);
            expect(frames[frames.length - 1]?.meta["unionSize"]).toBe(bruteUnion(edges));
        }
    });

    it("is deterministic and terminates cleanly", () => {
        expect(JSON.stringify(framesOf(mod.defaultInput))).toBe(JSON.stringify(framesOf(mod.defaultInput)));
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
