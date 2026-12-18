import { describe, expect, it } from "vitest";
import mod from "./network-simplex";

type Input = { vertices: string[]; edges: [number, number, number, number][]; demand: number };

/** Independent oracle: enumerate every integral flow within capacities. */
function bruteForce(input: Input): number {
    const { vertices, edges, demand } = input;
    const source = vertices[0] as string;
    const sink = vertices[vertices.length - 1] as string;
    const best = { cost: Infinity };
    const flows = new Array<number>(edges.length).fill(0);
    const walk = (index: number): void => {
        if (index === edges.length) {
            const balance = new Map<string, number>(vertices.map((v) => [v, 0]));
            let cost = 0;
            edges.forEach(([u, v, , w], i) => {
                const f = flows[i] as number;
                balance.set(String(u), (balance.get(String(u)) ?? 0) - f);
                balance.set(String(v), (balance.get(String(v)) ?? 0) + f);
                cost += f * w;
            });
            if ((balance.get(source) ?? 0) !== -demand) return;
            if ((balance.get(sink) ?? 0) !== demand) return;
            for (const v of vertices) {
                if (v !== source && v !== sink && (balance.get(v) ?? 0) !== 0) return;
            }
            if (cost < best.cost) best.cost = cost;
            return;
        }
        const cap = edges[index]?.[2] ?? 0;
        for (let f = 0; f <= cap; f += 1) {
            flows[index] = f;
            walk(index + 1);
        }
    };
    walk(0);
    return best.cost;
}

const lastMeta = (input: unknown): Record<string, unknown> => {
    const frames = [...mod.run(input)];
    return frames[frames.length - 1]?.meta ?? {};
};

describe("Network Simplex", () => {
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
    it("matches the exhaustive-flow oracle on the default and an alternate network", () => {
        const inputs: Input[] = [
            mod.defaultInput as Input,
            {
                vertices: ["0", "1", "2"],
                edges: [
                    [0, 1, 2, 4],
                    [1, 2, 2, 4],
                    [0, 2, 2, 1],
                ],
                demand: 2,
            },
        ];
        for (const input of inputs) {
            const meta = lastMeta(input);
            expect(meta.optimum).toBe(bruteForce(input));
            expect(meta.flow).toBe(input.demand);
        }
    });
    it("reports infeasibility when demand exceeds every cut", () => {
        const input: Input = {
            vertices: ["0", "1"],
            edges: [[0, 1, 1, 1]],
            demand: 3,
        };
        const meta = lastMeta(input);
        expect(meta.optimum).toBe(-1);
        expect(meta.flow).toBe(1);
    });
    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });
});
