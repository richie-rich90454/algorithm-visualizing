/**
 * monroe-method.test.ts – Exhaustive winner-set and assignment oracle, plus
 * quota validity, frame shape, determinism, and termination.
 */

import { describe, expect, it } from "vitest";
import mod from "./monroe-method";
import type { VisualFrame } from "@/types";

interface Task {
    voters: string[];
    candidates: string[];
    approvals: number[][];
    seats: number;
}

const input = mod.defaultInput as Task;
const frames = (task: Task = input): VisualFrame[] => [...mod.run(task)];

function oracle(task: Task): { score: number; subset: number[] } {
    const n = task.voters.length;
    const m = task.candidates.length;
    const k = Math.min(task.seats, m);
    const quota = k > 0 ? Math.ceil(n / k) : 0;
    let bestScore = -1;
    let bestSubset: number[] = [];
    const subset: number[] = [];
    const assign = new Array<number>(n).fill(0);

    const scoreAssignment = (): number => {
        const load = new Array<number>(k).fill(0);
        for (const winner of assign) {
            load[winner] = (load[winner] ?? 0) + 1;
        }
        if (load.some((count) => count > quota)) {
            return -1;
        }
        return assign.reduce(
            (sum, winner, voter) => sum + (task.approvals[voter]?.[subset[winner] as number] ?? 0),
            0,
        );
    };

    const enumerateAssignments = (voter: number): void => {
        if (voter === n) {
            const score = scoreAssignment();
            if (
                score > bestScore ||
                (score === bestScore && subset.join(",") < bestSubset.join(","))
            ) {
                bestScore = score;
                bestSubset = [...subset];
            }
            return;
        }
        for (let winner = 0; winner < k; winner += 1) {
            assign[voter] = winner;
            enumerateAssignments(voter + 1);
        }
    };

    const enumerateSubsets = (start: number): void => {
        if (subset.length === k) {
            enumerateAssignments(0);
            return;
        }
        for (let index = start; index < m; index += 1) {
            subset.push(index);
            enumerateSubsets(index + 1);
            subset.pop();
        }
    };
    enumerateSubsets(0);
    return { score: bestScore, subset: bestSubset };
}

describe("Monroe's Method", () => {
    const list = frames();
    const last = list[list.length - 1] as VisualFrame;

    it("emits well-formed frames that reference every pseudocode line", () => {
        const lines = new Set<number>();
        list.forEach((frame, index) => {
            expect(frame.stepNumber).toBe(index);
            expect(frame.entities.length).toBeGreaterThan(0);
            expect(frame.layout).toBe("grid");
            const line = frame.codeLineNumber ?? -1;
            expect(line).toBeGreaterThanOrEqual(0);
            expect(line).toBeLessThan(mod.pseudocode?.length ?? 0);
            lines.add(line);
        });
        expect([...lines].sort((a, b) => a - b)).toEqual((mod.pseudocode ?? []).map((_, i) => i));
    });

    it("matches the exhaustive assignment oracle", () => {
        const expected = oracle(input);
        expect(Number(last.meta.bestScore)).toBe(expected.score);
        expect(last.meta.bestSubset).toBe(expected.subset.join(","));
    });

    it("reports a quota-respecting assignment of every voter", () => {
        const winners = String(last.meta.bestSubset)
            .split(",")
            .filter(Boolean)
            .map(Number);
        const assignment = String(last.meta.assignment)
            .split(",")
            .filter(Boolean)
            .map(Number);
        expect(assignment.length).toBe(input.voters.length);
        expect(assignment.every((winner) => winners.includes(winner))).toBe(true);
        const quota = Math.ceil(input.voters.length / winners.length);
        for (const winner of winners) {
            expect(assignment.filter((value) => value === winner).length).toBeLessThanOrEqual(quota);
        }
        const score = assignment.reduce(
            (sum, winner, voter) => sum + (input.approvals[voter]?.[winner] ?? 0),
            0,
        );
        expect(score).toBe(Number(last.meta.bestScore));
    });

    it("is deterministic and terminates", () => {
        expect(JSON.stringify(frames())).toBe(JSON.stringify(list));
        expect(list.length).toBeGreaterThan(1);
    });
});
