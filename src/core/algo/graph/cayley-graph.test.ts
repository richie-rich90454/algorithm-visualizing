import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./cayley-graph";

const VALID = new Set([
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
]);

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const entity of frame.entities) {
            expect(VALID.has(entity.state)).toBe(true);
        }
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
            expect(VALID.has(edge.state)).toBe(true);
        }
    });
}

const gcd = (...values: number[]): number => {
    let result = 0;
    for (const value of values) {
        let a = Math.abs(result);
        let b = Math.abs(value);
        while (b !== 0) {
            [a, b] = [b, a % b];
        }
        result = a;
    }
    return result;
};

function reference(input: { n: number; generators: number[] }): {
    degree: number;
    edges: number;
    connected: boolean;
    diameter: number;
} {
    const { n } = input;
    const set = new Set<number>();
    for (const value of input.generators) {
        const residue = ((value % n) + n) % n;
        if (residue !== 0) {
            set.add(residue);
            set.add((n - residue) % n);
        }
    }
    const generators = [...set];
    const dist = new Map<number, number>([[0, 0]]);
    const queue = [0];
    for (let head = 0; head < queue.length; head += 1) {
        const u = queue[head]!;
        for (const s of generators) {
            const v = (u + s) % n;
            if (!dist.has(v)) {
                dist.set(v, (dist.get(u) ?? 0) + 1);
                queue.push(v);
            }
        }
    }
    return {
        degree: generators.length,
        edges: (n * generators.length) / 2,
        connected: dist.size === n,
        diameter: dist.size === n ? Math.max(...dist.values()) : -1,
    };
}

describe("Cayley Graph", () => {
    it("is regular with the expected size, connectivity, and diameter", () => {
        const cases = [
            { n: 8, generators: [1, 2] },
            { n: 7, generators: [1, 3] },
            { n: 6, generators: [2, 4] },
            { n: 9, generators: [3] },
        ];
        for (const input of cases) {
            const frames = [...mod.run(input)];
            checkFrames(frames);
            const final = frames.at(-1)!;
            const expected = reference(input);
            expect(final.meta["degree"]).toBe(expected.degree);
            expect(final.meta["edges"]).toBe(expected.edges);
            expect(final.meta["connected"]).toBe(expected.connected);
            expect(final.meta["diameter"]).toBe(expected.diameter);
            const degree = new Map<string, number>();
            for (const edge of final.edges) {
                degree.set(edge.sourceId, (degree.get(edge.sourceId) ?? 0) + 1);
                degree.set(edge.targetId, (degree.get(edge.targetId) ?? 0) + 1);
            }
            for (const entity of final.entities) {
                expect(degree.get(entity.id) ?? 0).toBe(expected.degree);
            }
        }
    });

    it("is vertex-transitive: every translation preserves edges", () => {
        const input = { n: 8, generators: [1, 2] };
        const final = [...mod.run(input)].at(-1)!;
        const edges = new Set(final.edges.map((edge) => edge.id.replace("edge-", "")));
        for (const pair of edges) {
            const [a, b] = pair.split("-").map(Number) as [number, number];
            for (let t = 0; t < input.n; t += 1) {
                const x = (a + t) % input.n;
                const y = (b + t) % input.n;
                const key = x < y ? `${x}-${y}` : `${y}-${x}`;
                expect(edges.has(key)).toBe(true);
            }
        }
    });

    it("agrees with the gcd connectivity criterion", () => {
        for (let n = 3; n <= 10; n += 1) {
            for (const generators of [[1], [2], [2, 3], [3, 4]]) {
                const frames = [...mod.run({ n, generators })];
                const final = frames.at(-1)!;
                const expected = gcd(n, ...generators) === 1;
                expect(final.meta["connected"]).toBe(expected);
            }
        }
    });

    it("references every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode?.length);
    });

    it("terminates and is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        expect(first.length).toBeLessThan(500);
        expect(JSON.stringify(first)).toBe(JSON.stringify([...mod.run(mod.defaultInput)]));
    });
});
