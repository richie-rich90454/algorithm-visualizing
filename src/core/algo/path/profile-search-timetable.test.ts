/**
 * profile-search-timetable.test.ts – Compares the label-setting profile against
 * exhaustive journey enumeration.
 */

import { describe, expect, it } from "vitest";
import profileSearch from "./profile-search-timetable";
import type { VisualFrame } from "@/types";

interface Task {
    stops: string[];
    connections: Array<[string, string, number, number]>;
    source: string;
    target: string;
}

function collect(input: unknown = profileSearch.defaultInput): VisualFrame[] {
    return [...profileSearch.run(input)];
}

function oracle(task: Task): string {
    const pairs: Array<{ departure: number; arrival: number }> = [];
    const walk = (stop: string, time: number, start: number, depth: number): void => {
        if (stop === task.target) {
            pairs.push({ departure: start, arrival: time });
            return;
        }
        if (depth > task.connections.length) {
            return;
        }
        task.connections.forEach(([from, to, departure, arrival]) => {
            if (from === stop && departure >= time) {
                walk(to, arrival, start, depth + 1);
            }
        });
    };
    task.connections.forEach(([from, to, departure, arrival]) => {
        if (from === task.source) {
            walk(to, arrival, departure, 1);
        }
    });
    const unique = [...new Map(pairs.map((p) => [`${p.departure}:${p.arrival}`, p])).values()];
    const frontier = unique.filter(
        (p) =>
            !unique.some(
                (q) =>
                    q !== p &&
                    q.departure >= p.departure &&
                    q.arrival <= p.arrival &&
                    (q.departure > p.departure || q.arrival < p.arrival),
            ),
    );
    return frontier
        .sort((a, b) => a.departure - b.departure || a.arrival - b.arrival)
        .map((p) => `${p.departure}:${p.arrival}`)
        .join(",");
}

describe("ProfileSearchTimetable", () => {
    const frames = collect();

    it("emits well-formed frames that reference every pseudocode line", () => {
        const lines = new Set<number>();
        frames.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("graph");
            const line = frame.codeLineNumber ?? -1;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(profileSearch.pseudocode?.length ?? 0);
            lines.add(line);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual(
            (profileSearch.pseudocode ?? []).map((_, index) => index),
        );
    });

    it("matches exhaustive journey enumeration", () => {
        const expected = oracle(profileSearch.defaultInput as Task);
        const last = frames[frames.length - 1] as VisualFrame;
        expect(last.meta.profile).toBe(expected);
    });

    it("keeps only Pareto-optimal pairs", () => {
        const last = frames[frames.length - 1] as VisualFrame;
        const pairs = String(last.meta.profile)
            .split(",")
            .filter(Boolean)
            .map((entry) => entry.split(":").map(Number) as [number, number]);
        for (const [departure, arrival] of pairs) {
            const dominated = pairs.some(
                ([otherDeparture, otherArrival]) =>
                    otherDeparture >= departure &&
                    otherArrival <= arrival &&
                    (otherDeparture > departure || otherArrival < arrival),
            );
            expect(dominated).toBe(false);
        }
    });

    it("terminates and is deterministic", () => {
        const again = collect();
        expect(JSON.stringify(again)).toBe(JSON.stringify(frames));
        expect(frames.length).toBeGreaterThan(1);
    });
});
