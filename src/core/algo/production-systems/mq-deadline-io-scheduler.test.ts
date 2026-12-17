/**
 * mq-deadline-io-scheduler.test.ts - Independent priority-queue oracle, frame
 * shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./mq-deadline-io-scheduler";
import type { VisualFrame } from "@/types";

type Op = "read" | "write";

interface RawInput {
    queues?: number;
    readTimeout?: number;
    writeTimeout?: number;
    requests?: Array<{ op?: string; sector?: number; arrival?: number; deadline?: number }>;
}

interface Request {
    index: number;
    op: Op;
    sector: number;
    arrival: number;
    deadline: number;
    queue: number;
}

function checkFrames(frames: VisualFrame[], queues: number, count: number): void {
    expect(frames.length).toBeGreaterThan(3);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities).toHaveLength(count);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.meta["rows"]).toBe(queues + 1);
        expect(frame.meta["cols"]).toBe(count);
    });
}

function normalize(input: RawInput) {
    const queues =
        typeof input.queues === "number" ? Math.max(1, Math.min(4, Math.floor(input.queues))) : 3;
    const readTimeout =
        typeof input.readTimeout === "number" ? Math.max(1, Math.floor(input.readTimeout)) : 3;
    const writeTimeout =
        typeof input.writeTimeout === "number"
            ? Math.max(readTimeout, Math.floor(input.writeTimeout))
            : 12;
    const raw = input.requests && input.requests.length > 0 ? input.requests.slice(0, 32) : [];
    const requests: Request[] = raw.map((item, index) => {
        const op: Op = item.op === "write" ? "write" : "read";
        const sector =
            typeof item.sector === "number" ? Math.max(0, Math.floor(item.sector)) : index * 4;
        const arrival =
            typeof item.arrival === "number" ? Math.max(0, Math.floor(item.arrival)) : 0;
        const deadline =
            typeof item.deadline === "number"
                ? Math.floor(item.deadline)
                : arrival + (op === "read" ? readTimeout : writeTimeout);
        return { index, op, sector, arrival, deadline, queue: sector % queues };
    });
    return { queues, requests };
}

function compareKeys(a: number[], b: number[]): number {
    for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
        const diff = (a[i] ?? 0) - (b[i] ?? 0);
        if (diff !== 0) return diff;
    }
    return 0;
}

function keyOf(request: Request, time: number): number[] {
    const expired = request.deadline <= time ? 0 : 1;
    const opRank = request.op === "read" ? 0 : 1;
    return [
        expired,
        expired === 0 ? request.deadline : opRank,
        opRank,
        request.deadline,
        request.queue,
        request.arrival,
        request.index,
    ];
}

/** Independent simulation: sort the pending list by the documented key each tick. */
function simulate(input: RawInput): { served: number[]; completion: string[] } {
    const { requests } = normalize(input);
    const ordered = [...requests].sort((a, b) => a.arrival - b.arrival || a.index - b.index);
    const pending: Request[] = [];
    const served: number[] = [];
    const completion: string[] = [];
    let admitted = 0;
    let time = Math.min(...requests.map((request) => request.arrival));
    while (served.length < requests.length) {
        while (admitted < ordered.length && ordered[admitted]!.arrival <= time) {
            pending.push(ordered[admitted]!);
            admitted += 1;
        }
        if (pending.length === 0) {
            time = Math.max(time, ordered[admitted]?.arrival ?? time);
            continue;
        }
        pending.sort((a, b) => compareKeys(keyOf(a, time), keyOf(b, time)));
        const chosen = pending.shift()!;
        served.push(chosen.index);
        completion.push(`${chosen.index}@${time}`);
        time += 1;
    }
    return { served, completion };
}

function runCase(input: RawInput): Record<string, unknown> {
    const frames = [...mod.run(input)];
    const { queues, requests } = normalize(input);
    checkFrames(frames, queues, requests.length);
    return frames[frames.length - 1]!.meta as Record<string, unknown>;
}

describe("MQ-Deadline Scheduler", () => {
    it("matches an independent priority simulation on the default workload", () => {
        const input = mod.defaultInput as RawInput;
        const meta = runCase(input);
        const expected = simulate(input);
        expect(meta["served"]).toEqual(expected.served);
        expect(meta["completion"]).toEqual(expected.completion);
        expect([...(meta["served"] as number[])].sort((a, b) => a - b)).toEqual(
            Array.from({ length: expected.served.length }, (_, index) => index),
        );
        const frames = [...mod.run(input)];
        expect(new Set(frames.map((frame) => frame.codeLineNumber)).size).toBe(
            mod.pseudocode?.length ?? 0,
        );
    });

    it("serves an expired request before a fresh read", () => {
        const input: RawInput = {
            queues: 2,
            readTimeout: 50,
            writeTimeout: 50,
            requests: [
                { op: "write", sector: 0, arrival: 0, deadline: 0 },
                { op: "read", sector: 2, arrival: 0, deadline: 50 },
                { op: "write", sector: 4, arrival: 0, deadline: 1 },
            ],
        };
        const meta = runCase(input);
        const expected = simulate(input);
        expect(meta["served"]).toEqual(expected.served);
        expect((meta["served"] as number[])[0]).toBe(0);
        expect((meta["served"] as number[])[1]).toBe(2);
    });

    it("matches the oracle on several seeded workloads", () => {
        let seed = 12345;
        const next = (): number => {
            seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
            return seed;
        };
        for (let trial = 0; trial < 12; trial += 1) {
            const queues = 1 + (next() % 4);
            const readTimeout = 1 + (next() % 6);
            const writeTimeout = readTimeout + (next() % 12);
            const requests = Array.from({ length: 1 + (next() % 10) }, (_, index) => ({
                op: next() % 2 === 0 ? "read" : "write",
                sector: next() % 40,
                arrival: next() % 8,
                deadline: index % 3 === 0 ? undefined : next() % 20,
            }));
            const input: RawInput = { queues, readTimeout, writeTimeout, requests };
            const meta = runCase(input);
            const expected = simulate(input);
            expect(meta["served"], `trial ${trial}`).toEqual(expected.served);
            expect(meta["completion"], `trial ${trial}`).toEqual(expected.completion);
        }
    });

    it("is deterministic across runs", () => {
        const first = runCase(mod.defaultInput as RawInput);
        const second = runCase(mod.defaultInput as RawInput);
        expect(first["served"]).toEqual(second["served"]);
        expect(first["completion"]).toEqual(second["completion"]);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(3);
        expect(generator.next().done).toBe(true);
    });
});
