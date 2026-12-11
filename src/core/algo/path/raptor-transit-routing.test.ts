/**
 * raptor-transit-routing.test.ts - Expanded-state Dijkstra oracle, frame shape,
 * pseudocode coverage, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./raptor-transit-routing";
import type { VisualFrame } from "@/types";

interface Route {
    stops: string[];
    offsets: number[];
}

function framesFor(input: unknown): VisualFrame[] {
    return [...mod.run(input)];
}

/**
 * Independent oracle: Dijkstra over (route, index) states. Riding a route
 * advances one stop at its travel time, switching routes at the same stop costs
 * the transfer time, and boarding at the source is free.
 */
function oracle(routes: Route[], source: string, target: string, transfer: number): number {
    const dist = new Map<string, number>();
    const queue: Array<[number, string]> = [[0, "S"]];
    dist.set("S", 0);
    const relax = (id: string, value: number): void => {
        if (value < (dist.get(id) ?? Infinity)) {
            dist.set(id, value);
            queue.push([value, id]);
        }
    };
    while (queue.length > 0) {
        queue.sort((a, b) => a[0] - b[0]);
        const [d, u] = queue.shift() as [number, string];
        if (d !== dist.get(u)) continue;
        if (u === "T") return d;
        if (u === "S") {
            routes.forEach((route, ri) =>
                route.stops.forEach((stop, i) => {
                    if (stop === source) relax(`${ri}:${i}`, 0);
                }),
            );
            continue;
        }
        const [ri, i] = u.split(":").map(Number) as [number, number];
        const route = routes[ri] as Route;
        if (i + 1 < route.stops.length) {
            relax(
                `${ri}:${i + 1}`,
                d + ((route.offsets[i + 1] as number) - (route.offsets[i] as number)),
            );
        }
        routes.forEach((other, rj) => {
            if (rj === ri) return;
            other.stops.forEach((stop, j) => {
                if (stop === route.stops[i]) relax(`${rj}:${j}`, d + transfer);
            });
        });
        if (route.stops[i] === target) relax("T", d);
    }
    return Infinity;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(1);
    const lines = mod.pseudocode?.length ?? 0;
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBeGreaterThan(0);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(lines);
        expect(frame.meta).toBeDefined();
    });
}

describe("RAPTOR Transit Routing", () => {
    it("matches the expanded-state Dijkstra oracle", () => {
        const cases = [
            {
                stops: (mod.defaultInput as Record<string, unknown>).stops as string[],
                routes: (mod.defaultInput as Record<string, unknown>).routes as Route[],
                source: "A",
                target: "F",
                transferTime: 2,
            },
            {
                stops: ["A", "B", "C", "D"],
                routes: [
                    { stops: ["A", "B"], offsets: [0, 4] },
                    { stops: ["B", "C"], offsets: [0, 3] },
                    { stops: ["C", "D"], offsets: [0, 2] },
                ],
                source: "A",
                target: "D",
                transferTime: 2,
            },
            {
                stops: ["A", "B", "C", "D"],
                routes: [
                    { stops: ["A", "B", "C", "D"], offsets: [0, 5, 9, 12] },
                    { stops: ["A", "D"], offsets: [0, 20] },
                ],
                source: "A",
                target: "D",
                transferTime: 1,
            },
            {
                stops: ["A", "B", "C"],
                routes: [{ stops: ["A", "B"], offsets: [0, 2] }],
                source: "A",
                target: "C",
                transferTime: 2,
            },
        ];
        for (const testCase of cases) {
            const frames = framesFor({ ...testCase, departure: 0 });
            checkFrames(frames);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(last.meta["arrival"]).toBe(
                oracle(testCase.routes, testCase.source, testCase.target, testCase.transferTime),
            );
        }
    });

    it("reports unreachable targets as infinity", () => {
        const last = framesFor({
            stops: ["A", "B", "C"],
            routes: [{ stops: ["A", "B"], offsets: [0, 1] }],
            source: "A",
            target: "C",
            departure: 0,
            transferTime: 0,
        }).pop() as VisualFrame;
        expect(last.meta["arrival"]).toBe(Infinity);
    });

    it("references every pseudocode line at least once", () => {
        const used = new Set(framesFor(mod.defaultInput).map((frame) => frame.codeLineNumber));
        (mod.pseudocode ?? []).forEach((_, index) => expect(used.has(index)).toBe(true));
    });

    it("is deterministic for the same input", () => {
        expect(framesFor(mod.defaultInput)).toEqual(framesFor(mod.defaultInput));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
