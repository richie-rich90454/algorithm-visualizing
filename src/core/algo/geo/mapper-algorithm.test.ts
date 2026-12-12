/**
 * mapper-algorithm.test.ts - Independent BFS-component oracle for nodes and
 * shared-point edges, frame shape, termination, and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./mapper-algorithm";

interface Input {
    points?: Array<[number, number]>;
    intervals?: number;
    overlap?: number;
    epsilon?: number;
}

const defaultPoints: Array<[number, number]> = [
    [0, 0], [1, 0.5], [1, -0.5], [2, 0], [4, 1], [5, 0],
    [5, 1], [6, 0.5], [8, -1], [9, 0], [9, 1], [10, 0.5],
];

function frames(input: unknown): VisualFrame[] {
    return Array.from(mod.run(input));
}

function shapes(fs: VisualFrame[]): void {
    const pc = mod.pseudocode ?? [];
    expect(pc.length).toBeGreaterThanOrEqual(5);
    expect(pc.length).toBeLessThanOrEqual(12);
    const seen = new Set<number>();
    fs.forEach((f, index) => {
        expect(f.stepNumber).toBe(index);
        expect(f.layout).toBe("graph");
        expect(f.description.length).toBeGreaterThanOrEqual(10);
        expect(f.codeLineNumber ?? -1).toBeGreaterThanOrEqual(0);
        expect(f.codeLineNumber ?? -1).toBeLessThan(pc.length);
        expect(f.entities.length).toBeGreaterThan(0);
        expect(Array.isArray(f.edges)).toBe(true);
        seen.add(f.codeLineNumber ?? -1);
    });
    for (let line = 0; line < pc.length; line += 1) {
        expect(seen.has(line), `line ${line} referenced`).toBe(true);
    }
}

/** Independent oracle: BFS components per interval, then shared-point edges. */
function expected(input: Input): { nodes: string[]; edges: string[] } {
    const points = input.points ?? defaultPoints;
    const intervals = input.intervals ?? 4;
    const overlap = input.overlap ?? 0.35;
    const epsilon = input.epsilon ?? 1.5;
    const xs = points.map((p) => p[0]);
    const low = Math.min(...xs);
    const high = Math.max(...xs);
    const span = high - low || 1;
    const width = span / (intervals - (intervals - 1) * overlap);
    const stride = width * (1 - overlap);
    const ranges = Array.from({ length: intervals }, (_, i) => {
        const start = low + i * stride;
        return [start, start + width] as [number, number];
    });
    const membersByInterval: number[][][] = [];
    for (const range of ranges) {
        const selected = points
            .map((p, i) => ({ p, i }))
            .filter(({ p }) => p[0] >= range[0] && p[0] <= range[1])
            .map(({ i }) => i);
        const visited = new Set<number>();
        const groups: number[][] = [];
        for (const start of selected) {
            if (visited.has(start)) continue;
            const queue = [start];
            visited.add(start);
            const group: number[] = [];
            while (queue.length > 0) {
                const current = queue.shift()!;
                group.push(current);
                for (const other of selected) {
                    if (visited.has(other)) continue;
                    const a = points[current]!;
                    const b = points[other]!;
                    if (Math.hypot(a[0] - b[0], a[1] - b[1]) <= epsilon) {
                        visited.add(other);
                        queue.push(other);
                    }
                }
            }
            groups.push(group.sort((x, y) => x - y));
        }
        groups.sort((x, y) => (x[0] ?? 0) - (y[0] ?? 0));
        membersByInterval.push(groups);
    }
    const nodes: string[] = [];
    membersByInterval.forEach((groups, interval) => {
        groups.forEach((_, index) => nodes.push(`n-${interval}-${index}`));
    });
    const edges = new Set<string>();
    for (let interval = 0; interval + 1 < intervals; interval += 1) {
        if (ranges[interval + 1]![0] > ranges[interval]![1]) continue;
        for (let left = 0; left < (membersByInterval[interval]?.length ?? 0); left += 1) {
            for (let right = 0; right < (membersByInterval[interval + 1]?.length ?? 0); right += 1) {
                const a = membersByInterval[interval]![left]!;
                const b = membersByInterval[interval + 1]![right]!;
                if (a.some((x) => b.includes(x))) {
                    edges.add(`n-${interval}-${left}--n-${interval + 1}-${right}`);
                }
            }
        }
    }
    return { nodes: nodes.sort(), edges: [...edges].sort() };
}

describe("Mapper Algorithm", () => {
    it("matches the independent component and shared-point oracle", () => {
        const cases: Input[] = [
            {},
            { intervals: 3, overlap: 0.5, epsilon: 1 },
            { intervals: 5, overlap: 0.2, epsilon: 2.5 },
            { points: [[0, 0], [10, 0]], intervals: 2, overlap: 0.1, epsilon: 1 },
            { points: [[0, 0], [0.5, 0], [3, 3], [3.4, 3]], intervals: 1, epsilon: 1 },
        ];
        for (const input of cases) {
            const fs = frames(input);
            shapes(fs);
            const last = fs[fs.length - 1]!;
            const want = expected(input);
            expect([...(last.meta.nodes as string[])].sort()).toEqual(want.nodes);
            expect([...(last.meta.edges as string[])].sort()).toEqual(want.edges);
        }
    });

    it("creates isolated nodes when intervals share no point", () => {
        const fs = frames({ points: [[0, 0], [10, 0]], intervals: 2, overlap: 0.1, epsilon: 1 });
        expect((fs[fs.length - 1]!.meta.edges as string[]).length).toBe(0);
        expect((fs[fs.length - 1]!.meta.nodes as string[]).length).toBe(2);
    });

    it("terminates cleanly and is deterministic", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(5);
        expect(generator.next().done).toBe(true);
        expect(JSON.stringify(frames(mod.defaultInput))).toBe(JSON.stringify(frames(mod.defaultInput)));
    });
});
