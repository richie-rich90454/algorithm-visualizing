/**
 * latest-departure-path.test.ts - Brute-force departure scan oracle, frame
 * shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./latest-departure-path";

type WindowEdge = [string, string, number, number, number];

interface Network {
    vertices: string[];
    edges: WindowEdge[];
    start: string;
    target: string;
    deadline: number;
}

/** Earliest arrival from a fixed departure, waiting for windows when needed. */
function earliestArrival(network: Network, departure: number): number {
    const arrivalIsh = new Map<string, number>(network.vertices.map((v) => [v, Infinity]));
    arrivalIsh.set(network.start, departure);
    const queue: Array<[number, string]> = [[departure, network.start]];
    while (queue.length > 0) {
        queue.sort((a, b) => a[0] - b[0]);
        const [time, u] = queue.shift() as [number, string];
        if (time > (arrivalIsh.get(u) ?? Infinity)) {
            continue;
        }
        for (const [a, b, w, open, close] of network.edges) {
            if (a !== u) {
                continue;
            }
            const enter = Math.max(time, open);
            if (enter > close) {
                continue;
            }
            const arrive = enter + w;
            if (arrive < (arrivalIsh.get(b) ?? Infinity)) {
                arrivalIsh.set(b, arrive);
                queue.push([arrive, b]);
            }
        }
    }
    const arrival = arrivalIsh.get(network.target);
    return arrival === undefined ? Infinity : arrival;
}

/** The latest integer departure whose arrival meets the deadline, else -1. */
function latestStart(network: Network): number {
    for (let t = network.deadline; t >= 0; t -= 1) {
        if (earliestArrival(network, t) <= network.deadline) {
            return t;
        }
    }
    return -1;
}

function seeded(seed: number): () => number {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 0x100000000;
    };
}

describe("Latest Departure Path", () => {
    it("matches the brute-force oracle on the default input", () => {
        const input = mod.defaultInput as Network;
        const frames = [...mod.run(input)];
        expect(frames[frames.length - 1]?.meta["latestStart"]).toBe(latestStart(input));
    });

    it("matches the oracle on random small networks", () => {
        const random = seeded(86420);
        for (let trial = 0; trial < 25; trial += 1) {
            const vertices = ["S", "A", "B", "C", "T"];
            const edges: WindowEdge[] = [];
            for (let i = 0; i < 7; i += 1) {
                const u = vertices[Math.floor(random() * (vertices.length - 1))] as string;
                const v = vertices[1 + Math.floor(random() * (vertices.length - 1))] as string;
                if (u === v) {
                    continue;
                }
                const open = Math.floor(random() * 8);
                const close = open + 1 + Math.floor(random() * 8);
                edges.push([u, v, 1 + Math.floor(random() * 4), open, close]);
            }
            const network: Network = {
                vertices,
                edges,
                start: "S",
                target: "T",
                deadline: 6 + Math.floor(random() * 8),
            };
            const frames = [...mod.run(network)];
            expect(frames[frames.length - 1]?.meta["latestStart"], `trial ${trial}`).toBe(
                latestStart(network),
            );
        }
    });

    it("emits well-formed frames and uses every pseudocode line", () => {
        const frames = [...mod.run(mod.defaultInput)];
        const used = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.layout).toBe("graph");
            expect(frame.description.length).toBeGreaterThan(10);
            const line = frame.codeLineNumber as number;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            used.add(line);
            const ids = new Set(frame.entities.map((entity) => entity.id));
            for (const edge of frame.edges) {
                expect(ids.has(edge.sourceId)).toBe(true);
                expect(ids.has(edge.targetId)).toBe(true);
            }
        });
        expect([...used].sort((a, b) => a - b)).toEqual(
            Array.from({ length: mod.pseudocode?.length ?? 0 }, (_, i) => i),
        );
    });

    it("is deterministic and terminates", () => {
        const first = JSON.stringify([...mod.run(mod.defaultInput)]);
        const second = JSON.stringify([...mod.run(mod.defaultInput)]);
        expect(first).toBe(second);
        const generator = mod.run(mod.defaultInput);
        for (const _frame of generator) {
            // drain
        }
        expect(generator.next().done).toBe(true);
    });
});
