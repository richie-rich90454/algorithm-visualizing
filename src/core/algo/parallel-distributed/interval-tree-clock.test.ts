/** interval-tree-clock.test.ts - Reachability oracle, soundness, frame shape, determinism. */

import { describe, expect, it } from "vitest";
import mod from "./interval-tree-clock";
import type { VisualFrame } from "@/types";

interface ClockEvent {
    proc: number;
    type: "send" | "receive";
    msg: string;
}

function checkFrames(frames: VisualFrame[], processes: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, i) => {
        expect(frame.stepNumber).toBe(i);
        expect(frame.layout).toBe("grid");
        expect(Number(frame.meta["rows"])).toBe(processes);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(new Set(frame.entities.map((e) => e.id)).size).toBe(frame.entities.length);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

/** Reachability closure of the event graph: program order plus message edges. */
function reachablePairs(events: ClockEvent[]): Set<string> {
    const n = events.length;
    const edges: number[][] = Array.from({ length: n }, () => []);
    const lastOf = new Map<number, number>();
    events.forEach((event, i) => {
        const previous = lastOf.get(event.proc);
        if (previous !== undefined) edges[previous]!.push(i);
        lastOf.set(event.proc, i);
    });
    const sends = new Map<string, number>();
    events.forEach((event, i) => {
        if (event.type === "send") sends.set(event.msg, i);
        else {
            const from = sends.get(event.msg);
            if (from !== undefined) edges[from]!.push(i);
        }
    });
    const pairs = new Set<string>();
    for (let start = 0; start < n; start += 1) {
        const seen = new Array<boolean>(n).fill(false);
        const stack = [start];
        seen[start] = true;
        while (stack.length > 0) {
            const node = stack.pop() as number;
            for (const next of edges[node] ?? []) {
                if (!seen[next]) {
                    seen[next] = true;
                    stack.push(next);
                }
            }
        }
        for (let end = 0; end < n; end += 1) if (seen[end] && end !== start) pairs.add(`${start}<${end}`);
    }
    return pairs;
}

describe("interval-tree-clock", () => {
    it("never claims a happened-before relation the event graph does not have", () => {
        const input = mod.defaultInput as { processes: number; events: ClockEvent[] };
        const frames = [...mod.run(input)];
        checkFrames(frames, input.processes);
        const final = frames[frames.length - 1]!;
        const relations = final.meta["relations"] as string[];
        const reachable = reachablePairs(input.events);
        for (const relation of relations) expect(reachable.has(relation)).toBe(true);
    });

    it("captures every message edge and every program-order edge", () => {
        const input = mod.defaultInput as { processes: number; events: ClockEvent[] };
        const relations = new Set(
            ([...mod.run(input)].pop()?.meta["relations"] as string[]) ?? [],
        );
        const sends = new Map<string, number>();
        input.events.forEach((event, i) => {
            if (event.type === "send") sends.set(event.msg, i);
            else {
                const from = sends.get(event.msg);
                expect(from).toBeDefined();
                expect(relations.has(`${from}<${i}`)).toBe(true);
            }
        });
        const lastOf = new Map<number, number>();
        input.events.forEach((event, i) => {
            const previous = lastOf.get(event.proc);
            if (previous !== undefined) expect(relations.has(`${previous}<${i}`)).toBe(true);
            lastOf.set(event.proc, i);
        });
    });

    it("reports the comparison of a send and its receive as true", () => {
        const frames = [...mod.run(mod.defaultInput)];
        expect(frames[frames.length - 1]!.meta["exampleHolds"]).toBe(true);
    });

    it("references every pseudocode line across the default run", () => {
        const used = new Set([...mod.run(mod.defaultInput)].map((f) => f.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(used.has(line)).toBe(true);
        }
    });

    it("is deterministic", () => {
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(
            JSON.stringify([...mod.run(mod.defaultInput)]),
        );
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
