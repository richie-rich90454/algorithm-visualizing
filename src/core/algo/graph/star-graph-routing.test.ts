import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import starRouting from "./star-graph-routing";

const VALID_STATES = new Set([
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

function collect(input: unknown): VisualFrame[] {
    return [...starRouting.run(input)];
}

function allPermutations(n: number): string[] {
    const symbols = Array.from({ length: n }, (_, index) => String(index + 1));
    const result: string[] = [];
    const build = (prefix: string, rest: string[]): void => {
        if (rest.length === 0) {
            result.push(prefix);
            return;
        }
        for (let index = 0; index < rest.length; index += 1) {
            build(prefix + rest[index], [...rest.slice(0, index), ...rest.slice(index + 1)]);
        }
    };
    build("", symbols);
    return result;
}

function referenceDistance(n: number, source: string, target: string): number {
    const labels = allPermutations(n);
    const adjacency = new Map<string, string[]>();
    for (const label of labels) {
        const neighbors: string[] = [];
        for (let position = 1; position < n; position += 1) {
            const symbols = label.split("");
            [symbols[0], symbols[position]] = [symbols[position], symbols[0]];
            neighbors.push(symbols.join(""));
        }
        adjacency.set(label, neighbors);
    }
    const distance = new Map<string, number>([[source, 0]]);
    const queue = [source];
    while (queue.length > 0) {
        const current = queue.shift() as string;
        if (current === target) return distance.get(current) as number;
        for (const neighbor of adjacency.get(current) ?? []) {
            if (!distance.has(neighbor)) {
                distance.set(neighbor, (distance.get(current) as number) + 1);
                queue.push(neighbor);
            }
        }
    }
    return -1;
}

describe("StarGraphRouting", () => {
    it("emits well-formed graph frames and terminates", () => {
        let index = 0;
        for (const frame of starRouting.run(starRouting.defaultInput)) {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.description.length).toBeGreaterThanOrEqual(10);
            expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
            expect(frame.codeLineNumber!).toBeLessThan(starRouting.pseudocode!.length);

            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const entity of frame.entities) {
                expect(entity.type).toBe("node");
                expect(VALID_STATES.has(entity.state)).toBe(true);
            }
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
                expect(VALID_STATES.has(edge.state)).toBe(true);
            }
            index += 1;
        }
        expect(index).toBeGreaterThan(0);
    });

    it("references every pseudocode line from at least one frame", () => {
        const referenced = new Set<number>();
        for (const frame of starRouting.run(starRouting.defaultInput)) {
            referenced.add(frame.codeLineNumber as number);
        }
        for (let line = 0; line < starRouting.pseudocode!.length; line += 1) {
            expect(referenced.has(line)).toBe(true);
        }
    });

    it("returns a shortest route (independent BFS oracle)", () => {
        const cases = [
            { size: 4, source: "1234", target: "4321" },
            { size: 3, source: "123", target: "321" },
            { size: 5, source: "12345", target: "54321" },
        ];
        for (const input of cases) {
            const frames = collect(input);
            const final = frames[frames.length - 1];
            const route = final.meta.route as string[];
            expect(route[0]).toBe(input.source);
            expect(route[route.length - 1]).toBe(input.target);
            expect(route.length - 1).toBe(
                referenceDistance(input.size, input.source, input.target),
            );

            for (let i = 1; i < route.length; i += 1) {
                const previous = route[i - 1].split("");
                const current = route[i].split("");
                const differing = previous
                    .map((symbol, index) => (symbol === current[index] ? -1 : index))
                    .filter((index) => index >= 0);
                expect(differing.length).toBe(2);
                expect(differing.includes(0)).toBe(true);
                expect([...previous].sort().join("")).toBe([...current].sort().join(""));
            }
        }
    });

    it("is deterministic across repeated runs", () => {
        expect(JSON.stringify(collect(starRouting.defaultInput))).toBe(
            JSON.stringify(collect(starRouting.defaultInput)),
        );
    });
});
