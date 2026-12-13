/**
 * pipeline-parallel-1f1b.ts - Pipeline Parallelism: GPipe versus 1F1B
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Pipeline parallelism splits a model into stages placed on different workers
 * and cuts a batch into microbatches. A forward pass flows stage by stage, and
 * a backward pass flows in the opposite direction. GPipe runs every forward
 * pass before any backward pass; 1F1B interleaves one backward with each later
 * forward so activations do not pile up. Both schedules have the same set of
 * tasks, and the idle stage-slots at the end are the pipeline bubble. This
 * module simulates both policies with unit-time tasks and compares makespan and
 * utilization.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 *   Time:  O(stages * microbatches + makespan * stages)
 *   Space: O(stages * makespan) for the timeline
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Rows are pipeline stages; columns are time slots.
 *   - A cell reads F3 for the forward of microbatch three or B3 for its backward.
 *   - Forward cells are yellow, backward cells are blue, and idle is gray.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface PipelineTask {
    kind: "F" | "B";
    mb: number;
    stage: number;
    start: number;
    end: number;
}

export interface PipelineSchedule {
    name: "gpipe" | "1f1b";
    stages: number;
    microbatches: number;
    tasks: PipelineTask[];
    slots: string[][];
    makespan: number;
    bubble: number;
    utilization: number;
}

/** Simulate one scheduling policy with unit-time stages. */
export function simulatePipeline(
    stages: number,
    microbatches: number,
    policy: "gpipe" | "1f1b",
): PipelineSchedule {
    const p = Math.max(1, Math.trunc(stages));
    const m = Math.max(1, Math.trunc(microbatches));
    const limit = 4 * (p + m) + 10;
    const forwardDone: boolean[][] = Array.from({ length: m }, () =>
        Array.from({ length: p }, () => false),
    );
    const backwardDone: boolean[][] = Array.from({ length: m }, () =>
        Array.from({ length: p }, () => false),
    );
    const forwardFinish: number[][] = Array.from({ length: m }, () =>
        Array.from({ length: p }, () => -1),
    );
    const backwardFinish: number[][] = Array.from({ length: m }, () =>
        Array.from({ length: p }, () => -1),
    );
    const stageFree = Array.from({ length: p }, () => 0);
    const forwardCount = Array.from({ length: p }, () => 0);
    const warmup = Math.min(p, m);
    const tasks: PipelineTask[] = [];
    const slots: string[][] = Array.from({ length: p }, () =>
        Array.from({ length: limit }, () => "-"),
    );

    for (let time = 0; time < limit; time += 1) {
        for (let stage = 0; stage < p; stage += 1) {
            if (stageFree[stage]! > time) continue;
            let forward = -1;
            for (let mb = 0; mb < m; mb += 1) {
                if (
                    !forwardDone[mb]![stage] &&
                    (stage === 0 ||
                        (forwardFinish[mb]![stage - 1]! >= 0 &&
                            forwardFinish[mb]![stage - 1]! <= time))
                ) {
                    forward = mb;
                    break;
                }
            }
            let backward = -1;
            for (let mb = m - 1; mb >= 0; mb -= 1) {
                if (
                    forwardFinish[mb]![stage]! >= 0 &&
                    forwardFinish[mb]![stage]! <= time &&
                    !backwardDone[mb]![stage] &&
                    (stage === p - 1 ||
                        (backwardFinish[mb]![stage + 1]! >= 0 &&
                            backwardFinish[mb]![stage + 1]! <= time))
                ) {
                    backward = mb;
                    break;
                }
            }
            let choice: "F" | "B" | null;
            if (policy === "gpipe") {
                choice = forward >= 0 ? "F" : backward >= 0 ? "B" : null;
            } else if (forwardCount[stage]! < warmup) {
                choice = forward >= 0 ? "F" : backward >= 0 ? "B" : null;
            } else {
                choice = backward >= 0 ? "B" : forward >= 0 ? "F" : null;
            }
            if (choice === "F") {
                forwardDone[forward]![stage] = true;
                forwardFinish[forward]![stage] = time + 1;
                forwardCount[stage] = forwardCount[stage]! + 1;
                tasks.push({ kind: "F", mb: forward, stage, start: time, end: time + 1 });
                slots[stage]![time] = `F${forward}`;
                stageFree[stage] = time + 1;
            } else if (choice === "B") {
                backwardDone[backward]![stage] = true;
                backwardFinish[backward]![stage] = time + 1;
                tasks.push({ kind: "B", mb: backward, stage, start: time, end: time + 1 });
                slots[stage]![time] = `B${backward}`;
                stageFree[stage] = time + 1;
            }
        }
    }

    const makespan = tasks.reduce((max, task) => Math.max(max, task.end), 0);
    const work = 2 * m * p;
    const bubble = makespan * p - work;
    return {
        name: policy,
        stages: p,
        microbatches: m,
        tasks,
        slots: slots.map((row) => row.slice(0, makespan)),
        makespan,
        bubble,
        utilization: work / (makespan * p),
    };
}

function timelineCells(schedule: PipelineSchedule, upto: number): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let stage = 0; stage < schedule.stages; stage += 1) {
        for (let time = 0; time <= upto; time += 1) {
            const label = schedule.slots[stage]?.[time] ?? "-";
            let state: EntityState = "idle";
            if (label !== "-")
                state = time === upto ? "active" : label.startsWith("F") ? "sorted" : "comparing";
            entities.push({
                id: `slot-${stage}-${time}`,
                type: "cell",
                label,
                value: label,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: stage, col: time },
            });
        }
    }
    return entities;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { stages?: number; microbatches?: number } | null) ?? {};
    const stages = Math.max(1, Math.min(6, Math.trunc(task.stages ?? 4)));
    const microbatches = Math.max(1, Math.min(12, Math.trunc(task.microbatches ?? 8)));
    const gpipe = simulatePipeline(stages, microbatches, "gpipe");
    const oneF1B = simulatePipeline(stages, microbatches, "1f1b");
    const base = {
        stages,
        microbatches,
        gpipeMakespan: gpipe.makespan,
        oneF1BMakespan: oneF1B.makespan,
        gpipeBubble: gpipe.bubble,
        oneF1BBubble: oneF1B.bubble,
        gpipeUtilization: Number(gpipe.utilization.toFixed(4)),
        oneF1BUtilization: Number(oneF1B.utilization.toFixed(4)),
    };
    let step = 0;

    yield {
        stepNumber: step,
        entities: timelineCells(gpipe, 0),
        edges: [],
        description: `Pipeline with ${stages} stages and ${microbatches} microbatches.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...base, policy: "gpipe", time: 0 },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: timelineCells(gpipe, 0),
        edges: [],
        description: `Each stage queues ${microbatches} forward and ${microbatches} backward tasks.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { ...base, policy: "gpipe", time: 0 },
    };
    step += 1;

    for (let time = 0; time < gpipe.makespan; time += 1) {
        yield {
            stepNumber: step,
            entities: timelineCells(gpipe, time),
            edges: [],
            description: `GPipe at time ${time}: all forwards run before any backward.`,
            codeLineNumber: time === 0 ? 7 : 5,
            layout: "grid",
            meta: { ...base, policy: "gpipe", time },
        };
        step += 1;
    }

    for (let time = 0; time < oneF1B.makespan; time += 1) {
        const atTime = oneF1B.tasks.filter((taskAt) => taskAt.start === time);
        const forwards = atTime.filter((taskAt) => taskAt.kind === "F").length;
        const backwards = atTime.filter((taskAt) => taskAt.kind === "B").length;
        const warmup = forwards > 0 && backwards === 0 && time < Math.min(stages, microbatches) * 2;
        const drain = forwards === 0 && backwards > 0;
        const line = warmup ? 2 : drain ? 4 : forwards > 0 && backwards > 0 ? 3 : 5;
        yield {
            stepNumber: step,
            entities: timelineCells(oneF1B, time),
            edges: [],
            description: `1F1B at time ${time}: ${forwards} forward(s) and ${backwards} backward(s) start.`,
            codeLineNumber: line,
            layout: "grid",
            meta: { ...base, policy: "1f1b", time },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: timelineCells(oneF1B, oneF1B.makespan - 1),
        edges: [],
        description: `Bubble: GPipe ${gpipe.bubble} idle slots versus 1F1B ${oneF1B.bubble}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { ...base, policy: "1f1b", time: oneF1B.makespan },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: timelineCells(oneF1B, oneF1B.makespan - 1),
        edges: [],
        description: `Compare makespan ${gpipe.makespan} with ${oneF1B.makespan} and utilization ${gpipe.utilization.toFixed(3)} with ${oneF1B.utilization.toFixed(3)}.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: { ...base, policy: "both" },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: timelineCells(oneF1B, oneF1B.makespan - 1),
        edges: [],
        description: `Done: 1F1B uses ${oneF1B.utilization > gpipe.utilization ? "less" : "no less"} bubble than GPipe.`,
        codeLineNumber: 9,
        layout: "grid",
        meta: { ...base, policy: "both", done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Split a model into stages and a batch into microbatches. While one microbatch is in its backward pass, another can be moving forward, so stages stay busy. GPipe fills the pipeline with forwards first, which parks many activations in memory. 1F1B releases each microbatch's activations as soon as its backward pass finishes, trading a small scheduling twist for much lower memory.",
        invariants: [
            "A forward task at stage s starts only after the same microbatch finished stage s-1.",
            "A backward task at stage s starts only after that microbatch's forward at s and its backward at s+1.",
            "No stage runs two tasks in the same time slot.",
            "Every schedule performs exactly microbatches times stages forwards and the same number of backwards.",
        ],
        correctness:
            "The simulation assigns a task only when both its data dependency and its stage are free, so every produced timeline respects the pipeline dependencies. Both policies schedule from the same ready set and differ only in priority, so both complete all 2*m*p tasks. The bubble is the number of stage slots minus the tasks, which is exactly the time stages spend idle before the last backward finishes.",
        complexityRationale:
            "The event loop visits at most makespan time steps and p stages, with a constant scan over m microbatches to find ready work, giving O(makespan * p * m) worst case, reported here as O(p * m + makespan * p) for the stored timeline. The slots array uses p rows of makespan entries.",
        uses: [
            "Training large models across many devices",
            "Choosing a memory-versus-throughput schedule for distributed training",
            "A teaching model for pipeline bubbles and stage utilization",
        ],
        references: [
            "Huang et al., GPipe: Efficient Training of Giant Neural Networks using Pipeline Parallelism, 2019",
            "Narayanan et al., PipeDream: Generalized Pipeline Parallelism for DNN Training, 2019",
        ],
        workedExample:
            "With four stages and eight microbatches, GPipe finishes its last forward at time 11 and its last backward at time 21, for a makespan of 22 stage-slots per row and 24 idle slots in total. 1F1B starts backwards earlier, so its bubble is smaller even though it runs exactly the same 64 tasks.",
    },
    id: "pipeline-parallel-1f1b",
    name: "Pipeline Parallelism (GPipe vs 1F1B)",
    category: "parallel-distributed",
    complexity: { time: "O(p*m + makespan*p)", space: "O(p*makespan)" },
    defaultInput: { stages: 4, microbatches: 8 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the number of stages and microbatches",
        "assign each stage a queue of forward and backward tasks",
        "schedule warmup forwards until every stage holds min(stages, microbatches)",
        "steady state: alternate one backward with one forward per free stage",
        "drain the remaining backward tasks",
        "record stage start and finish times",
        "compute the bubble as idle stage slots",
        "repeat for the all-forward-then-all-backward schedule",
        "compare makespan and bubble fraction",
        "done: report utilization for both schedules",
    ],
};

export default module;
