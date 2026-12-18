/**
 * concordance-index.ts - Harrell's Concordance Index
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The concordance index measures how well a risk score orders survival times.
 * It scans every pair of subjects and keeps the pairs that are comparable:
 * the subject with the shorter observed time must have experienced the event,
 * otherwise the pair carries no information. A comparable pair is concordant
 * when the earlier subject has the higher risk, tied when the risks are equal,
 * and discordant otherwise. The index is the fraction of comparable pairs that
 * are concordant, counting ties as one half. It generalizes the area under the
 * ROC curve to censored outcomes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) for n subjects
 *   Space: O(n) for the subject records
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per subject at its survival time and predicted risk.
 *   - The active pair is joined by an edge whose color reflects concordant,
 *     tied, discordant, or skipped.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Subject {
    time: number;
    event: number;
    risk: number;
}

function makeSubjects(subjects: Subject[], pair: [number, number] | null): VisualEntity[] {
    return subjects.map((subject, index) => {
        let state: EntityState = subject.event === 1 ? "visited" : "unvisited";
        if (pair !== null && (index === pair[0] || index === pair[1])) {
            state = "comparing";
        }
        return {
            id: `subject-${index}`,
            type: "node" as const,
            label: `t=${subject.time}${subject.event === 1 ? "+" : "-"} r=${subject.risk.toFixed(2)}`,
            value: subject.risk,
            state,
            x: subject.time,
            y: subject.risk,
            width: 0,
            height: 0,
            metadata: { index, time: subject.time, event: subject.event, risk: subject.risk },
        };
    });
}

/** The concordance index generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            times?: number[];
            events?: number[];
            risks?: number[];
        } | null) ?? {};
    const times =
        Array.isArray(task.times) && task.times.length > 1
            ? task.times.slice(0, 60).map(Number)
            : [2, 4, 6, 8, 10, 12];
    const events =
        Array.isArray(task.events) && task.events.length === times.length
            ? task.events.map((value) => (Number(value) > 0 ? 1 : 0))
            : [1, 1, 0, 1, 0, 1];
    const risks =
        Array.isArray(task.risks) && task.risks.length === times.length
            ? task.risks.map(Number)
            : [0.9, 0.9, 0.6, 0.6, 0.3, 0.2];
    const subjects: Subject[] = times.map((time, index) => ({
        time,
        event: events[index] ?? 0,
        risk: risks[index] ?? 0,
    }));

    let comparable = 0;
    let concordant = 0;
    let tied = 0;
    let step = 0;
    const index = (): number => (comparable === 0 ? 0.5 : (concordant + 0.5 * tied) / comparable);

    const pairEdge = (i: number, j: number, state: EntityState, label: string): VisualEdge => ({
        id: `pair-${i}-${j}`,
        sourceId: `subject-${i}`,
        targetId: `subject-${j}`,
        label,
        state,
        directed: false,
    });

    const frame = (
        description: string,
        codeLineNumber: number,
        pair: [number, number] | null,
        edgeState: EntityState,
        edgeLabel: string,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeSubjects(subjects, pair),
        edges: pair === null ? [] : [pairEdge(pair[0], pair[1], edgeState, edgeLabel)],
        description,
        codeLineNumber,
        layout: "point",
        meta: {
            comparable,
            concordant,
            tied,
            cIndex: index(),
            times: [...times],
            events: [...events],
            risks: [...risks],
            ...extra,
        },
    });

    yield frame(
        "Read the survival times, event indicators, and predicted risks.",
        0,
        null,
        "idle",
        "",
    );
    step += 1;

    yield frame(
        "Initialize the comparable, concordant, and tied counts to zero.",
        1,
        null,
        "idle",
        "",
    );
    step += 1;

    for (let i = 0; i < subjects.length - 1; i += 1) {
        for (let j = i + 1; j < subjects.length; j += 1) {
            const a = subjects[i]!;
            const b = subjects[j]!;
            const earlier = a.time <= b.time ? i : j;
            const later = earlier === i ? j : i;
            const pair: [number, number] = [i, j];

            yield frame(`Consider the pair (${i}, ${j}).`, 2, pair, "comparing", "pair");
            step += 1;

            if (
                subjects[earlier]!.time === subjects[later]!.time ||
                subjects[earlier]!.event !== 1
            ) {
                yield frame(
                    "The earlier time is censored or tied, so the pair is not comparable.",
                    3,
                    pair,
                    "error",
                    "skip",
                );
                step += 1;
                continue;
            }

            comparable += 1;
            yield frame(
                "The earlier subject had an event, so the pair is comparable.",
                4,
                pair,
                "active",
                "comparable",
            );
            step += 1;

            const earlierRisk = subjects[earlier]!.risk;
            const laterRisk = subjects[later]!.risk;
            let relation = "discordant";
            if (earlierRisk > laterRisk) {
                concordant += 1;
                relation = "concordant";
            } else if (earlierRisk === laterRisk) {
                tied += 1;
                relation = "tied";
            }
            yield frame(
                relation === "concordant"
                    ? "The earlier subject has the higher risk, so count a concordance."
                    : relation === "tied"
                      ? "The risks are equal, so count a half concordance."
                      : "The earlier subject has the lower risk, so count a discordance.",
                5,
                pair,
                relation === "concordant" ? "path" : relation === "tied" ? "highlight" : "error",
                relation,
                { relation, earlier, later },
            );
            step += 1;
        }
    }

    yield frame(
        `C = (${concordant} + 0.5 * ${tied}) / ${comparable} = ${index().toFixed(4)}.`,
        6,
        null,
        "idle",
        "",
    );
    step += 1;

    yield frame(`Done: the concordance index is ${index().toFixed(4)}.`, 7, null, "idle", "", {
        complete: true,
    });
}

/** The concordance index module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "If a risk score is useful, the patient who fails sooner should generally look riskier. The concordance index checks exactly that for every pair where we actually know who failed first. Pairs involving a censored earlier time are ignored because we cannot tell who came first. Counting ties as half a win turns the comparisons into a single number between zero and one, where one half is the performance of a random score.",
        invariants: [
            "Only pairs whose earlier time is an observed event are counted.",
            "Every comparable pair contributes one to the denominator.",
            "The index always lies between zero and one when at least one pair is comparable.",
        ],
        correctness:
            "Each comparable pair is an independent comparison of the risk ordering against the observed ordering. The estimator is a U-statistic of degree two over those comparisons, so it is unbiased for the probability of concordance given comparability. Ties contribute one half because a random ordering of the two risks agrees half the time.",
        complexityRationale:
            "All unordered pairs are visited once, which is n(n - 1)/2 pairs, so time is O(n^2). Each frame copies n subject records and at most one edge, and the running counts are constant size, so space is O(n) per frame.",
        uses: [
            "Evaluating survival models such as Cox regression",
            "Ranking patients by predicted risk",
            "Comparing risk scores on censored outcomes",
        ],
        references: [
            "Harrell et al., Evaluating the Yield of Medical Tests, JAMA, 1982",
            "Uno et al., On the C-statistics for Evaluating Overall Adequacy of Risk Prediction Procedures with Censored Survival Data, Statistics in Medicine, 2011",
        ],
        workedExample:
            "With subjects at times 2, 4, 6, 8, 10, 12 and risks 0.9, 0.9, 0.6, 0.6, 0.3, 0.2, the first pair ties at risk and contributes 0.5. The pair at times 8 and 10 is comparable and the earlier subject is riskier, contributing 1. If five pairs are comparable with three concordant and one tied, C is (3 + 0.5) / 5 = 0.7.",
    },
    id: "concordance-index",
    name: "Concordance Index",
    category: "statistics-probability",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: {
        times: [2, 4, 6, 8, 10, 12],
        events: [1, 1, 0, 1, 0, 1],
        risks: [0.9, 0.9, 0.6, 0.6, 0.3, 0.2],
    },
    visualType: "point",
    run,
    pseudocode: [
        "read survival times, event indicators, and predicted risks",
        "initialize comparable, concordant, and tied counts to zero",
        "for every pair of subjects (i, j)",
        "if the earlier time is censored or the times are equal, skip the pair",
        "mark the pair comparable",
        "if the earlier subject has the higher risk count a concordance, else count a tie when risks are equal",
        "compute C = (concordant + 0.5 tied) / comparable",
        "done: report the concordance index",
    ],
};

export default module;
