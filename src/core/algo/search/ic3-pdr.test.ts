/**
 * ic3-pdr.test.ts – Oracle, shape, termination and determinism checks for
 * IC3 / PDR against breadth-first reachability.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./ic3-pdr";

interface Instance {
    variables: number;
    init: number[];
    bad: number[];
    transitions: Array<[number, number]>;
    maxSteps?: number;
}

/** Independent oracle: can a bad state be reached from Init by BFS? */
function reachable(instance: Instance): { reachable: boolean; path: number[] } {
    const bad = new Set(instance.bad);
    const start = instance.init[0] as number;
    if (bad.has(start)) return { reachable: true, path: [start] };
    const parent = new Map<number, number>([[start, -1]]);
    const queue: number[] = [start];
    while (queue.length > 0) {
        const state = queue.shift() as number;
        for (const [u, v] of instance.transitions) {
            if (u !== state || parent.has(v)) continue;
            parent.set(v, state);
            if (bad.has(v)) {
                const path: number[] = [v];
                let cursor = state;
                while (cursor !== -1) {
                    path.unshift(cursor);
                    cursor = parent.get(cursor) ?? -1;
                }
                return { reachable: true, path };
            }
            queue.push(v);
        }
    }
    return { reachable: false, path: [] };
}

function collect(input: unknown = mod.defaultInput): VisualFrame[] {
    return [...mod.run(input)];
}

function checkShape(frames: VisualFrame[]): void {
    const lines = mod.pseudocode?.length ?? 0;
    expect(lines).toBeGreaterThanOrEqual(5);
    expect(lines).toBeLessThanOrEqual(12);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        const k = frame.meta["k"] as number;
        const size = 1 << (mod.defaultInput as Instance).variables;
        expect(frame.entities).toHaveLength((k + 1) * size);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber as number).toBeLessThan(lines);
        expect(frame.layout).toBe("grid");
        expect(frame.meta).toBeTypeOf("object");
    });
    const used = new Set(frames.map((frame) => frame.codeLineNumber));
    for (let line = 0; line < lines; line += 1) {
        expect(used.has(line), `pseudocode line ${line} is never referenced`).toBe(true);
    }
}

describe("IC3 / PDR", () => {
    it("emits well-formed frames and terminates on the default system", () => {
        const frames = collect();
        expect(frames.length).toBeGreaterThan(8);
        checkShape(frames);
        expect((frames[frames.length - 1] as VisualFrame).meta["verdict"]).toBe("SAFE");
    });

    it("agrees with breadth-first reachability on several systems", () => {
        const instances: Instance[] = [
            mod.defaultInput as Instance,
            {
                variables: 3,
                init: [0],
                bad: [3],
                transitions: [
                    [0, 1],
                    [1, 3],
                    [2, 3],
                ],
            },
            {
                variables: 3,
                init: [0],
                bad: [5],
                transitions: [
                    [0, 1],
                    [1, 0],
                ],
            },
            {
                variables: 2,
                init: [0, 3],
                bad: [2],
                transitions: [
                    [0, 1],
                    [1, 2],
                    [3, 1],
                ],
            },
            { variables: 2, init: [0], bad: [3], transitions: [[0, 0]] },
            { variables: 2, init: [0], bad: [0], transitions: [] },
        ];
        for (const instance of instances) {
            const oracle = reachable(instance);
            const frames = collect(instance);
            const last = frames[frames.length - 1] as VisualFrame;
            expect(last.meta["verdict"], JSON.stringify(instance)).toBe(
                oracle.reachable ? "UNSAFE" : "SAFE",
            );
            if (oracle.reachable) {
                const path = last.meta["path"] as number[];
                expect(instance.init).toContain(path[0]);
                expect(instance.bad).toContain(path[path.length - 1]);
                for (let i = 0; i + 1 < path.length; i += 1) {
                    const edge = instance.transitions.some(
                        ([u, v]) => u === path[i] && v === path[i + 1],
                    );
                    expect(edge, `${path[i]} -> ${path[i + 1]}`).toBe(true);
                }
            }
        }
    });

    it("is deterministic for the same input", () => {
        expect(JSON.stringify(collect())).toBe(JSON.stringify(collect()));
        expect(
            JSON.stringify(
                collect({
                    variables: 3,
                    init: [0],
                    bad: [3],
                    transitions: [
                        [0, 1],
                        [1, 3],
                    ],
                }),
            ),
        ).toBe(
            JSON.stringify(
                collect({
                    variables: 3,
                    init: [0],
                    bad: [3],
                    transitions: [
                        [0, 1],
                        [1, 3],
                    ],
                }),
            ),
        );
    });
});
