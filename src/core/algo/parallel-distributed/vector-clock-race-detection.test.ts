/**
 * vector-clock-race-detection.test.ts - Happens-before DAG oracle, soundness,
 * completeness at variable granularity, frame shape, determinism, termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./vector-clock-race-detection";
import type { VisualFrame } from "@/types";

type Action = "read" | "write" | "acquire" | "release";

interface RawEvent {
    thread?: number;
    action?: string;
    variable?: string;
    lock?: number;
}

interface Event {
    index: number;
    thread: number;
    action: Action;
    variable: string;
    lock: number;
}

function normalize(input: { threads?: number; events?: RawEvent[] }) {
    const threads = typeof input.threads === "number" ? Math.max(1, Math.min(8, Math.floor(input.threads))) : 2;
    const raw = input.events && input.events.length > 0 ? input.events.slice(0, 60) : [];
    const events: Event[] = raw.map((item, index) => {
        const action: Action =
            item.action === "write" || item.action === "acquire" || item.action === "release" ? item.action : "read";
        return {
            index,
            thread: typeof item.thread === "number" ? Math.max(0, Math.min(threads - 1, Math.floor(item.thread))) : 0,
            action,
            variable: typeof item.variable === "string" && item.variable.length > 0 ? item.variable : "x",
            lock: typeof item.lock === "number" ? Math.floor(item.lock) : 0,
        };
    });
    return { threads, events };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.entities).toHaveLength(Number(frame.meta["rows"]) * Number(frame.meta["cols"]));
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
    });
}

/** Independent happens-before oracle: reachability in the event DAG. */
function oracleRaces(events: Event[]): Set<string> {
    const n = events.length;
    const reach: boolean[][] = Array.from({ length: n }, () => new Array<boolean>(n).fill(false));
    const lastByThread = new Map<number, number>();
    events.forEach((event) => {
        const previous = lastByThread.get(event.thread);
        if (previous !== undefined) reach[previous]![event.index] = true;
        lastByThread.set(event.thread, event.index);
    });
    for (const release of events) {
        if (release.action !== "release") continue;
        for (const acquire of events) {
            if (acquire.index > release.index && acquire.action === "acquire" && acquire.lock === release.lock) {
                reach[release.index]![acquire.index] = true;
            }
        }
    }
    for (let k = 0; k < n; k += 1) {
        for (let i = 0; i < n; i += 1) {
            if (!reach[i]![k]) continue;
            for (let j = 0; j < n; j += 1) {
                if (reach[k]![j]) reach[i]![j] = true;
            }
        }
    }
    const races = new Set<string>();
    for (let i = 0; i < n; i += 1) {
        for (let j = i + 1; j < n; j += 1) {
            const a = events[i]!;
            const b = events[j]!;
            if (a.variable !== b.variable) continue;
            if (a.action !== "read" && a.action !== "write") continue;
            if (b.action !== "read" && b.action !== "write") continue;
            if (a.action === "read" && b.action === "read") continue;
            if (reach[i]![j] || reach[j]![i]) continue;
            races.add(`${a.variable}:${i}:${j}`);
        }
    }
    return races;
}

function runCase(input: { threads?: number; events?: RawEvent[] }) {
    const frames = [...mod.run(input)];
    checkFrames(frames);
    const meta = frames[frames.length - 1]!.meta as Record<string, unknown>;
    return { frames, meta, races: meta["races"] as string[] };
}

describe("Happens-Before Race Detection", () => {
    it("reports only real races and covers every racy variable", () => {
        const input = mod.defaultInput as { threads: number; events: RawEvent[] };
        const { races } = runCase(input);
        const oracle = oracleRaces(normalize(input).events);
        expect(oracle.size).toBeGreaterThan(0);
        for (const race of races) expect(oracle.has(race)).toBe(true);
        const oracleVariables = new Set([...oracle].map((entry) => entry.split(":")[0]));
        const reportedVariables = new Set(races.map((entry) => entry.split(":")[0]));
        for (const variable of oracleVariables) expect(reportedVariables.has(variable)).toBe(true);
    });

    it("reports no race when every access is protected by one lock", () => {
        const input: { threads: number; events: RawEvent[] } = {
            threads: 2,
            events: [
                { thread: 0, action: "acquire", lock: 0 },
                { thread: 0, action: "write", variable: "x" },
                { thread: 0, action: "release", lock: 0 },
                { thread: 1, action: "acquire", lock: 0 },
                { thread: 1, action: "read", variable: "x" },
                { thread: 1, action: "write", variable: "x" },
                { thread: 1, action: "release", lock: 0 },
                { thread: 0, action: "acquire", lock: 0 },
                { thread: 0, action: "read", variable: "x" },
                { thread: 0, action: "release", lock: 0 },
            ],
        };
        const { races, meta } = runCase(input);
        expect(oracleRaces(normalize(input).events).size).toBe(0);
        expect(races).toEqual([]);
        expect(meta["raceCount"]).toBe(0);
    });

    it("flags an unlocked write-read pair", () => {
        const { races } = runCase({
            threads: 2,
            events: [
                { thread: 0, action: "write", variable: "z" },
                { thread: 1, action: "read", variable: "z" },
            ],
        });
        expect(races).toEqual(["z:0:1"]);
    });

    it("matches the oracle on several seeded traces", () => {
        let seed = 777;
        const next = (): number => {
            seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
            return seed;
        };
        for (let trial = 0; trial < 25; trial += 1) {
            const threads = 1 + (next() % 4);
            const actions: Action[] = ["read", "write", "acquire", "release"];
            const events = Array.from({ length: 4 + (next() % 14) }, () => ({
                thread: next() % threads,
                action: actions[next() % actions.length],
                variable: next() % 2 === 0 ? "x" : "y",
                lock: next() % 2,
            }));
            const input = { threads, events };
            const { races } = runCase(input);
            const oracle = oracleRaces(normalize(input).events);
            for (const race of races) expect(oracle.has(race), `trial ${trial}: ${race}`).toBe(true);
            const oracleVariables = new Set([...oracle].map((entry) => entry.split(":")[0]));
            const reportedVariables = new Set(races.map((entry) => entry.split(":")[0]));
            for (const variable of oracleVariables) {
                expect(reportedVariables.has(variable), `trial ${trial}: ${variable}`).toBe(true);
            }
        }
    });

    it("is deterministic across runs", () => {
        const first = runCase(mod.defaultInput as { threads: number; events: RawEvent[] });
        const second = runCase(mod.defaultInput as { threads: number; events: RawEvent[] });
        expect(first.races).toEqual(second.races);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(4);
        expect(generator.next().done).toBe(true);
    });
});
