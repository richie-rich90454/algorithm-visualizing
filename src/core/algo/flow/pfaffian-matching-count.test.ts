/** pfaffian-matching-count.test.ts - brute-force matching oracle, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./pfaffian-matching-count";
import type { VisualFrame } from "@/types";

const framesOf = (input: unknown): VisualFrame[] => [...mod.run(input)];

const countOf = (frames: VisualFrame[]): number =>
    Number(frames[frames.length - 1]?.meta["matchings"] ?? -1);

const checkFrames = (frames: VisualFrame[], requireAllLines = false): void => {
    expect(frames.length).toBeGreaterThan(0);
    const lines = mod.pseudocode?.length ?? 0;
    const referenced = new Set<number>();
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("graph");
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

const bruteMatchings = (vertexCount: number, edges: Array<[number, number]>): number => {
    const adj: number[][] = Array.from({ length: vertexCount }, () => []);
    for (const [u, v] of edges) {
        adj[u]?.push(v);
        adj[v]?.push(u);
    }
    const used = new Array<boolean>(vertexCount).fill(false);
    const go = (): number => {
        let first = -1;
        for (let i = 0; i < vertexCount; i += 1) {
            if (!used[i]) {
                first = i;
                break;
            }
        }
        if (first < 0) return 1;
        used[first] = true;
        let total = 0;
        for (const other of adj[first] ?? []) {
            if (used[other]) continue;
            used[other] = true;
            total += go();
            used[other] = false;
        }
        used[first] = false;
        return total;
    };
    return go();
};

describe("Planar Matching Count (Pfaffian)", () => {
    it("counts the 11 domino tilings of a 3 by 4 grid", () => {
        const frames = framesOf(mod.defaultInput);
        checkFrames(frames, true);
        expect(countOf(frames)).toBe(11);
    });

    it("matches brute force on cycles and random planar subgraphs", () => {
        const cycle = (k: number): { vertices: Array<[string, number, number]>; edges: Array<[string, string]> } => ({
            vertices: Array.from({ length: k }, (_, i) => [
                String(i),
                Math.cos((2 * Math.PI * i) / k),
                Math.sin((2 * Math.PI * i) / k),
            ] as [string, number, number]),
            edges: Array.from({ length: k }, (_, i) => [String(i), String((i + 1) % k)] as [string, string]),
        });
        const cases = [cycle(4), cycle(6), cycle(5), cycle(8)];
        for (const input of cases) {
            const frames = framesOf(input);
            checkFrames(frames);
            const ids = new Map(input.vertices.map(([label], i) => [label, i]));
            const edges = input.edges.map(([u, v]) => [ids.get(u) as number, ids.get(v) as number] as [number, number]);
            expect(countOf(frames)).toBe(bruteMatchings(input.vertices.length, edges));
        }

        let seed = 424242;
        const rand = (): number => {
            seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
            return seed / 0x100000000;
        };
        for (let trial = 0; trial < 8; trial += 1) {
            const rows = 2 + Math.floor(rand() * 2);
            const cols = 2 + Math.floor(rand() * 2);
            const vertices: Array<[string, number, number]> = [];
            for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) vertices.push([`${r},${c}`, c, r]);
            const edges: Array<[string, string]> = [];
            for (let r = 0; r < rows; r += 1) {
                for (let c = 0; c < cols; c += 1) {
                    if (c + 1 < cols && rand() < 0.85) edges.push([`${r},${c}`, `${r},${c + 1}`]);
                    if (r + 1 < rows && rand() < 0.85) edges.push([`${r},${c}`, `${r + 1},${c}`]);
                }
            }
            const ids = new Map(vertices.map(([label], i) => [label, i]));
            const numeric = edges.map(([u, v]) => [ids.get(u) as number, ids.get(v) as number] as [number, number]);
            const frames = framesOf({ vertices, edges });
            checkFrames(frames);
            expect(countOf(frames)).toBe(bruteMatchings(vertices.length, numeric));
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
