/**
 * ultimatum-game.ts - Ultimatum Game by Backward Induction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * One player proposes how to split a pot, and the other either accepts or
 * rejects. Acceptance gives the offer to the responder and the rest to the
 * proposer; rejection gives both nothing. With a responder who has a fixed
 * minimum acceptable offer, the responder's choice is trivial for every
 * offer, and the proposer picks the accepted offer that leaves the most for
 * themselves. The result is the subgame perfect equilibrium of the one-shot
 * game.
 *
 * ---------------------------------------------------------------------------
 * Scope of the model
 * ---------------------------------------------------------------------------
 * Offers are whole numbers and the responder's threshold is known, so the
 * game is solved exactly. Fairness preferences, uncertainty about the
 * threshold, and repeated play are not modeled.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(pot) offers
 *   Space: O(pot) for the offer bars
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each bar is an offer, with height equal to the proposer's payoff.
 *   - Accepted offers are green, rejected offers are red.
 *   - The equilibrium offer is highlighted in the final frames.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface UltimatumInput {
    pot?: number;
    threshold?: number;
}

function bar(offer: number, proposer: number, accepted: boolean, best: boolean): VisualEntity {
    const state: EntityState = best ? "active" : accepted ? "sorted" : "error";
    return {
        id: `offer-${offer}`,
        type: "bar",
        label: `${offer}`,
        value: proposer,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { offer, accepted, proposer },
    };
}

/** Solve the take-it-or-leave-it game. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as UltimatumInput | null) ?? {};
    const pot = Math.max(1, Math.min(typeof task.pot === "number" ? Math.trunc(task.pot) : 10, 12));
    const threshold = Math.max(
        0,
        Math.min(typeof task.threshold === "number" ? Math.trunc(task.threshold) : 4, pot + 2),
    );

    const offers = Array.from({ length: pot + 1 }, (_v, offer) => offer);
    const accepted = offers.map((offer) => offer >= threshold);
    const proposer = offers.map((offer, index) => (accepted[index] ? pot - offer : 0));
    const responder = offers.map((offer, index) => (accepted[index] ? offer : 0));
    let bestOffer = -1;
    let bestPayoff = 0;
    for (const offer of offers) {
        if (offer >= threshold && (bestOffer < 0 || pot - offer > bestPayoff)) {
            bestPayoff = pot - offer;
            bestOffer = offer;
        }
    }

    let step = 0;
    const frame = (
        line: number,
        description: string,
        activeOffer: number,
        best: boolean,
        extra: Record<string, number | string | boolean | number[]>,
    ): VisualFrame => ({
        stepNumber: step,
        entities: offers.map((offer, index) =>
            bar(offer, proposer[index] ?? 0, accepted[index] ?? false, best && offer === bestOffer),
        ),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            pot,
            threshold,
            offers,
            accepted,
            proposer,
            responder,
            bestOffer,
            bestPayoff,
            disagreement: 0,
            activeOffer,
            ...extra,
        },
    });

    yield frame(
        0,
        `Pot ${pot}; the responder will accept only offers of at least ${threshold}.`,
        -1,
        false,
        {},
    );
    step += 1;
    yield frame(
        1,
        `Scan every offer from 0 to ${pot} and test it against the threshold.`,
        -1,
        false,
        {},
    );
    step += 1;

    for (const offer of offers) {
        const isAccepted = offer >= threshold;
        yield frame(
            isAccepted ? 2 : 3,
            isAccepted
                ? `Offer ${offer} is accepted: proposer keeps ${pot - offer}, responder gets ${offer}.`
                : `Offer ${offer} is rejected: both players get zero.`,
            offer,
            false,
            { proposer: proposer[offer] ?? 0, responder: responder[offer] ?? 0 },
        );
        step += 1;
    }

    yield frame(
        4,
        bestOffer >= 0
            ? `The best accepted offer is ${bestOffer}, leaving the proposer ${bestPayoff}.`
            : "No offer reaches the threshold, so every offer is rejected.",
        bestOffer,
        true,
        {},
    );
    step += 1;
    yield frame(
        5,
        `Compare the best payoff ${bestPayoff} with the disagreement payoff 0.`,
        bestOffer,
        true,
        {},
    );
    step += 1;
    yield frame(
        6,
        bestOffer >= 0
            ? `Done: offer ${bestOffer} is accepted, giving the proposer ${bestPayoff} and the responder ${bestOffer}.`
            : "Done: disagreement, both players receive zero.",
        bestOffer,
        true,
        {},
    );
}

/** The ultimatum game module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The responder moves last, so reason from there: given an offer, accepting beats rejecting exactly when the offer is at least the threshold. The proposer knows this and keeps the largest share that the responder will still accept, which is the smallest acceptable offer. Offering more only gives money away.",
        invariants: [
            "For every offer, the responder's decision is a best response to the threshold.",
            "The proposer's chosen offer maximizes the proposer payoff among accepted offers.",
            "Rejected offers yield zero for both players.",
        ],
        correctness:
            "Backward induction solves the last mover first. Accepting offer o gives the responder o, while rejecting gives zero, so acceptance is optimal exactly when o is at least the threshold. Anticipating that, the proposer's payoff is pot minus o on accepted offers and zero otherwise; it is largest at the smallest accepted offer. Both players therefore play best responses at the equilibrium, which is the definition of subgame perfection.",
        complexityRationale:
            "There are pot plus one offers, each tested once for acceptance and once for the proposer payoff, so time is linear in the pot. One bar per offer gives linear space.",
        uses: [
            "Teaching backward induction in sequential games",
            "Modeling wage bargaining and take-it-or-leave-it sales",
            "A baseline for experiments on fairness and rejections",
        ],
        references: [
            "Güth, Schmittberger, and Schwarze, An Experimental Analysis of Ultimatum Bargaining, 1982",
            "Rubinstein, Perfect Equilibrium in a Bargaining Model, Econometrica, 1982",
        ],
        workedExample:
            "With a pot of 10 and a threshold of 4, offers below 4 are rejected. Each accepted offer o leaves the proposer 10 minus o, which is largest at o = 4. The proposer offers 4, keeps 6, and the responder receives 4. Offering 5 would still be accepted but leaves only 5.",
    },
    id: "ultimatum-game",
    name: "Ultimatum Game (Backward Induction)",
    category: "game",
    complexity: { time: "O(pot)", space: "O(pot)" },
    defaultInput: { pot: 10, threshold: 4 },
    visualType: "array",
    run,
    pseudocode: [
        "fix the pot P and the responder's minimum acceptable offer m",
        "for each offer o from zero to P, the responder accepts when o is at least m",
        "on acceptance the proposer gets P minus o and the responder gets o",
        "on rejection both players get zero",
        "the proposer keeps the accepted offer that maximizes their own payoff",
        "compare that payoff with the disagreement payoff of zero",
        "done: report the equilibrium offer and both payoffs",
    ],
};

export default module;
