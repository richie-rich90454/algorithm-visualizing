import { describe, expect, it } from "vitest";
import mod from "./feasible-circulation-demands";

type Task = {
    vertices: string[];
    edges: Array<[string | number, string | number, number, number]>;
    demand: number[];
};

/** Independent oracle: enumerate every integer flow within the bounds. */
function oracle(task: Task): boolean {
    const vertices = task.vertices.map(String);
    const ranges = task.edges.map(([, , lo, hi]) => {
        const values: number[] = [];
        for (let f = lo; f <= hi; f += 1) values.push(f);
        return values;
    });
    const total = ranges.reduce((product, values) => product * values.length, 1);
    for (let combo = 0; combo < total; combo += 1) {
        let rest = combo;
        const flow = ranges.map((values) => {
            const value = values[rest % values.length] ?? 0;
            rest = Math.floor(rest / values.length);
            return value;
        });
        const net = new Map(vertices.map((v) => [v, 0]));
        task.edges.forEach(([a, b], i) => {
            net.set(String(a), (net.get(String(a)) ?? 0) + (flow[i] ?? 0));
            net.set(String(b), (net.get(String(b)) ?? 0) - (flow[i] ?? 0));
        });
        if (vertices.every((v, i) => (net.get(v) ?? 0) === (task.demand[i] ?? 0))) return true;
    }
    return false;
}

function verdict(task: Task): boolean {
    const frames = [...mod.run(task)];
    return frames[frames.length - 1]?.meta?.["feasible"] === true;
}

describe("Feasible Circulation with Demands", () => {
    it("yields at least one frame", () => {
        const generator = mod.run(mod.defaultInput);
        const first = generator.next();
        expect(first.done).toBe(false);
        expect(Array.isArray(first.value?.entities)).toBe(true);
    });
    it("finishes and the generator terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let frames = 0;
        for (const frame of generator) {
            expect(frame.entities.length).toBeGreaterThan(0);
            frames += 1;
        }
        expect(frames).toBeGreaterThan(0);
    });
    it("matches the brute-force oracle on small networks", () => {
        const cases: Task[] = [
            mod.defaultInput as Task,
            { vertices: ["0", "1"], edges: [[0, 1, 0, 2]], demand: [1, -1] },
            { vertices: ["0", "1"], edges: [[0, 1, 0, 2]], demand: [2, -2] },
            { vertices: ["0", "1"], edges: [[0, 1, 0, 2]], demand: [3, -3] },
            { vertices: ["0", "1"], edges: [], demand: [0, -5] },
            {
                vertices: ["0", "1", "2"],
                edges: [
                    [0, 1, 1, 2],
                    [1, 2, 1, 2],
                    [2, 0, 1, 2],
                ],
                demand: [1, -1, 0],
            },
        ];
        for (const task of cases) {
            expect(verdict(task)).toBe(oracle(task));
        }
    });
});
