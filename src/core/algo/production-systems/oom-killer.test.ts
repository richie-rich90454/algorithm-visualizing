/**
 * oom-killer.test.ts - Independent score oracle, greedy victim order, score
 * bounds, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod, { oomScore } from "./oom-killer";
import type { VisualFrame } from "@/types";

interface Process {
    pid: number;
    name: string;
    rss: number;
    adj: number;
}

const INPUT = mod.defaultInput as {
    totalMemory: number;
    neededMemory: number;
    processes: Process[];
};

/** Independent score computation: floor(x + 0.5) instead of round, reversed clamp. */
function oracleScore(process: Process, total: number): number {
    const scaled = Math.floor((process.rss * 1000) / total + 0.5) + process.adj;
    return Math.min(1000, Math.max(0, scaled));
}

/** Independent greedy victim order with a stable sort. */
function oracleVictims(processes: Process[], total: number, needed: number): string[] {
    const ranked = processes
        .map((process, index) => ({ process, index, score: oracleScore(process, total) }))
        .sort((left, right) => right.score - left.score || left.index - right.index);
    const victims: string[] = [];
    let freed = 0;
    for (const entry of ranked) {
        if (freed >= needed) break;
        victims.push(entry.process.name);
        freed += entry.process.rss;
    }
    return victims;
}

function checkFrames(frames: VisualFrame[], rows: number): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.meta["rows"]).toBe(rows);
        expect(frame.meta["cols"]).toBe(4);
        expect(frame.entities.length).toBe(rows * 4);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThan(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
    });
}

describe("OOM killer", () => {
    it("computes bounded scores that match the oracle", () => {
        const cases: Process[] = [
            ...INPUT.processes,
            { pid: 1, name: "tiny", rss: 0, adj: 900 },
            { pid: 2, name: "huge", rss: 1_000_000, adj: -900 },
            { pid: 3, name: "bias", rss: 4096, adj: 5000 },
            { pid: 4, name: "shield", rss: 4096, adj: -5000 },
        ];
        for (const process of cases) {
            const score = oomScore(process, INPUT.totalMemory);
            expect(score).toBe(oracleScore(process, INPUT.totalMemory));
            expect(score).toBeGreaterThanOrEqual(0);
            expect(score).toBeLessThanOrEqual(1000);
        }
    });

    it("kills processes in the greedy order the oracle predicts", () => {
        const frames = [...mod.run(INPUT)];
        checkFrames(frames, INPUT.processes.length);
        const final = frames[frames.length - 1]!.meta;
        expect(final["killed"]).toEqual(
            oracleVictims(INPUT.processes, INPUT.totalMemory, INPUT.neededMemory),
        );
        expect(Number(final["freedMemory"])).toBeGreaterThanOrEqual(INPUT.neededMemory);
        expect(Number(final["remainingNeed"])).toBe(0);
    });

    it("never selects a killed process twice and always frees a real process", () => {
        const frames = [...mod.run(INPUT)];
        const killed = frames[frames.length - 1]!.meta["killed"] as string[];
        expect(new Set(killed).size).toBe(killed.length);
        const byName = new Map(INPUT.processes.map((process) => [process.name, process]));
        const recovered = killed.reduce((sum, name) => sum + (byName.get(name)?.rss ?? 0), 0);
        expect(Number(frames[frames.length - 1]!.meta["freedMemory"])).toBe(recovered);
    });

    it("references every pseudocode line and is deterministic", () => {
        const frames = [...mod.run(INPUT)];
        const referenced = new Set(frames.map((frame) => frame.codeLineNumber));
        expect([...referenced].sort()).toEqual((mod.pseudocode ?? []).map((_, index) => index));
        expect(JSON.stringify([...mod.run(mod.defaultInput)])).toBe(JSON.stringify(frames));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
