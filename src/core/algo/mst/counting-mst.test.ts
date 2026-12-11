import { describe, expect, it } from "vitest";
import mod from "./counting-mst";

type Frame = ReturnType<typeof mod.run> extends Generator<infer F> ? F : never;

/** Independent oracle: enumerate every spanning tree and count the lightest. */
function brute(vertices: string[], edges: Array<[string, string, number]>): { count: number; weight: number } {
    const n = vertices.length;
    const index = new Map(vertices.map((v, i) => [v, i] as const));
    let best = Infinity;
    let count = 0;
    const chosen: number[] = [];
    const choose = (start: number): void => {
        if (chosen.length === n - 1) {
            const parent = Array.from({ length: n }, (_, i) => i);
            const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x] as number)));
            let weight = 0;
            let ok = true;
            for (const e of chosen) {
                const [a, b, w] = edges[e] as [string, string, number];
                const ia = index.get(a) as number;
                const ib = index.get(b) as number;
                if (find(ia) === find(ib)) {
                    ok = false;
                    break;
                }
                parent[find(ia)] = find(ib);
                weight += w;
            }
            if (ok) {
                if (weight < best) {
                    best = weight;
                    count = 1;
                } else if (weight === best) {
                    count += 1;
                }
            }
            return;
        }
        for (let e = start; e < edges.length; e += 1) {
            chosen.push(e);
            choose(e + 1);
            chosen.pop();
        }
    };
    choose(0);
    return { count, weight: best };
}

function checkFrames(frames: Frame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(Array.isArray(frame.entities)).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.layout).toBe("graph");
        expect(frame.meta).toBeDefined();
        const ids = new Set(frame.entities.map((entity) => entity.id));
        for (const edge of frame.edges) {
            expect(ids.has(edge.sourceId)).toBe(true);
            expect(ids.has(edge.targetId)).toBe(true);
        }
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < lines; line += 1) {
        expect(used.has(line)).toBe(true);
    }
}

describe("Counting Minimum Spanning Trees", () => {
    it("emits well-formed frames covering every pseudocode line", () => {
        checkFrames([...mod.run(mod.defaultInput)]);
    });

    it("matches exhaustive enumeration on several graphs", () => {
        const cases: Array<{ vertices: string[]; edges: Array<[string, string, number]> }> = [
            {
                vertices: ["A", "B", "C", "D"],
                edges: [
                    ["A", "B", 1],
                    ["A", "C", 1],
                    ["B", "C", 1],
                    ["B", "D", 2],
                    ["C", "D", 2],
                ],
            },
            {
                vertices: ["A", "B", "C", "D"],
                edges: [
                    ["A", "B", 1],
                    ["B", "C", 2],
                    ["C", "D", 3],
                    ["D", "A", 10],
                ],
            },
            {
                vertices: ["A", "B", "C"],
                edges: [
                    ["A", "B", 1],
                    ["B", "C", 1],
                    ["C", "A", 1],
                ],
            },
            {
                vertices: ["A", "B", "C", "D"],
                edges: [
                    ["A", "B", 1],
                    ["A", "C", 1],
                    ["A", "D", 1],
                    ["B", "C", 1],
                    ["B", "D", 1],
                    ["C", "D", 1],
                ],
            },
            {
                vertices: ["A", "B", "C", "D"],
                edges: [
                    ["A", "B", 1],
                    ["B", "C", 1],
                    ["A", "C", 1],
                    ["C", "D", 1],
                ],
            },
        ];
        for (const task of cases) {
            const expected = brute(task.vertices, task.edges);
            const frames = [...mod.run(task)];
            const last = frames[frames.length - 1];
            expect(Number(last?.meta.count)).toBe(expected.count);
            expect(Number(last?.meta.totalWeight)).toBe(expected.weight);
        }
    });

    it("is deterministic for the same input", () => {
        const a = JSON.stringify([...mod.run(mod.defaultInput)]);
        const b = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(a).toBe(b);
    });
});
