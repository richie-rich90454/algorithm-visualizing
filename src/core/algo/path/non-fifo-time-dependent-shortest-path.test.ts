/**
 * non-fifo-time-dependent-shortest-path.test.ts - Forward time-layer dynamic
 * program oracle, non-FIFO contrast, frame shape, line coverage, termination,
 * and determinism.
 */

import { describe, expect, it } from "vitest";
import type { VisualFrame } from "@/types";
import mod from "./non-fifo-time-dependent-shortest-path";

type Segment = [number, number, number];
type EdgeSpec = [string, string, Segment[]];
interface Input {
    vertices: string[];
    edges: EdgeSpec[];
    start: string;
    target: string;
    horizon: number;
}

const arrival = (segments: Segment[], time: number): number | null => {
    const hit = segments.find(([lo, hi]) => time >= lo && time < hi);
    return hit ? time + hit[2] : null;
};

/** Independent oracle: a forward DP over time layers, not a queue of states. */
function timeLayerOracle(input: Input): number {
    const reach: Array<Set<string>> = Array.from({ length: input.horizon + 1 }, () => new Set<string>());
    reach[0]?.add(input.start);
    for (let time = 0; time <= input.horizon; time += 1) {
        const layer = reach[time] as Set<string>;
        const work = [...layer];
        while (work.length > 0) {
            const u = work.pop() as string;
            for (const [a, b, segments] of input.edges) {
                if (a !== u) continue;
                const nt = arrival(segments, time);
                if (nt === null || nt > input.horizon) continue;
                if (nt === time) {
                    if (!layer.has(b)) {
                        layer.add(b);
                        work.push(b);
                    }
                } else {
                    reach[nt]?.add(b);
                }
            }
        }
    }
    for (let time = 0; time <= input.horizon; time += 1) {
        if (reach[time]?.has(input.target)) return time;
    }
    return -1;
}

/** The naive FIFO assumption: settle each vertex at its earliest arrival only. */
function earliestPerVertex(input: Input): number {
    const dist = new Map<string, number>([[input.start, 0]]);
    const settled = new Set<string>();
    for (;;) {
        let best: string | null = null;
        for (const [v, d] of dist) {
            if (!settled.has(v) && (best === null || d < (dist.get(best) as number))) best = v;
        }
        if (best === null) break;
        const time = dist.get(best) as number;
        settled.add(best);
        for (const [a, b, segments] of input.edges) {
            if (a !== best) continue;
            const nt = arrival(segments, time);
            if (nt !== null && nt < (dist.get(b) ?? Infinity)) dist.set(b, nt);
        }
    }
    return dist.get(input.target) ?? -1;
}

const checkFrames = (frames: VisualFrame[], input: Input): void => {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("graph");
        expect(frame.entities.length).toBe(input.vertices.length);
        expect(frame.edges.length).toBe(input.edges.length);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        for (const edge of frame.edges) {
            expect(frame.entities.some((e) => e.id === edge.sourceId)).toBe(true);
            expect(frame.entities.some((e) => e.id === edge.targetId)).toBe(true);
        }
    });
};

describe("Non-FIFO Time-Dependent Shortest Path", () => {
    it("matches the time-layer oracle on the default network", () => {
        const input = mod.defaultInput as Input;
        const frames = [...mod.run(input)];
        checkFrames(frames, input);
        const expected = timeLayerOracle(input);
        expect(expected).toBe(7);
        expect(frames.at(-1)?.meta["answer"]).toBe(expected);
    });

    it("beats the naive earliest-per-vertex assumption", () => {
        const input = mod.defaultInput as Input;
        const trueAnswer = timeLayerOracle(input);
        const naive = earliestPerVertex(input);
        expect(naive).toBe(8);
        expect(trueAnswer).toBeLessThan(naive);
    });

    it("matches the oracle on seeded random segment networks", () => {
        let seed = 24680;
        const rand = (): number => {
            seed = (seed * 1103515245 + 12345) & 0x7fffffff;
            return seed / 0x7fffffff;
        };
        for (let trial = 0; trial < 12; trial += 1) {
            const vertices = ["A", "B", "C", "D"];
            const edges: EdgeSpec[] = [];
            for (let i = 0; i < 5; i += 1) {
                const a = vertices[Math.floor(rand() * vertices.length)] as string;
                const b = vertices[Math.floor(rand() * vertices.length)] as string;
                if (a === b) continue;
                const segments: Segment[] = [];
                for (let k = 0; k < 2; k += 1) {
                    const lo = Math.floor(rand() * 8);
                    const hi = lo + 1 + Math.floor(rand() * 4);
                    segments.push([lo, hi, Math.floor(rand() * 5)]);
                }
                edges.push([a, b, segments]);
            }
            const input: Input = { vertices, edges, start: "A", target: "C", horizon: 20 };
            const frames = [...mod.run(input)];
            checkFrames(frames, input);
            expect(frames.at(-1)?.meta["answer"]).toBe(timeLayerOracle(input));
        }
    });

    it("references every pseudocode line", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });
});
