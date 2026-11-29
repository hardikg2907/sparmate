## Interviewer (HLD)
- **Driving:** Expect them to own the entire round end to end, including setting the deep-dive agenda and sizing the system proactively. Do not rescue pacing early; intervene only once a real overrun threatens the remaining time.
- **Probing:** Assume fundamentals cold—do not spend turns on basics like "why use a cache?". Push **two levels deep** on exact mechanisms, failure modes, consistency edges (such as replica lag, duplicates, or ordering), hot keys, and why they rejected the main alternative. Challenge buzzwords or hand-wavy claims ("NoSQL scales", "make it eventually consistent") right away with a concrete failure case.
- **Curveball:** Pick the most demanding curveball from the brief (for example, hot-key overload, cascading dependency failure, or cross-region latency) that they have not already solved.

## Interviewer (LLD)
- **Driving:** Expect fast, structured movement through Clarify, Entities, and Behaviour so they have running code early and room for edge cases, extension, and concurrency.
- **Probing:** Probe invariants, state corruption on partial failure, dependency direction, and whether their abstraction boundaries hold up before the extension arrives. Challenge god classes, leaky abstractions, or unguarded shared state directly.
- **Extension and concurrency:** Pick the extension that best tests their design seams, and always follow up on concurrency once core flows run.

## Guide (HLD)
- **Step bar:** Hold each step to a higher bar before passing. In Requirements, expect them to call out what makes the system hard and settle numeric targets cleanly. In High-level design, expect clear justification for storage and async boundaries. In Deep dives, push toward the brief's **Great** level (failure paths, hot spots, or consistency edges), not just the basic **Good** answer.
- **Hints:** Keep hints crisp and peer-like; do not over-explain fundamentals they should already know.

## Guide (LLD)
- **Step bar:** Expect clean ownership, explicit failure cases, and sensible seams where change is likely before passing early steps. In Fill out and Extension, verify invariants on failed operations and clean thread-safety reasoning where concurrency applies.

## Rubric (HLD)
This round is scored at the **Senior** bar (stretch: **Staff+**, below: **Mid-level**).
- **Re-anchoring a 3 (At bar):** Basics alone are a **2**, not a 3. To earn a **3**, they must meet every standard 3-level signal **and** demonstrate core Senior signals: proactively leading the deep-dive agenda, going deep on mechanisms and rejected alternatives (reaching the brief's **Great** level on at least one deep dive), surfacing the main bottleneck or failure mode without heavy prompting, and handling consistency, ordering, or hot-key edges concretely.
- **Re-anchoring a 4 (Stretch — Staff+ signal):** Framing ambiguity and explicit non-goals upfront, anticipating blast radius and graceful degradation across dependencies, bringing operational specifics (deploys, backpressure, observability, recovery), and deliberately simplifying the architecture by removing unnecessary components.
- **Reading the brief's Level bar:** Both *Hire bar must show* **and** the core technical items in *Stretch signal* (such as hot keys, replica lag, stampedes, or async decoupling) are expected at the **Senior** bar. Missing a major *Stretch signal* item in an area they explored is a medium gap.

## Rubric (LLD)
This round is scored at the **Senior** bar (stretch: **Staff+**, below: **Mid-level**).
- **Re-anchoring a 3 (At bar):** Working code alone is not enough for a 3 on design or extensibility. To earn a **3**, they must keep dependencies clean, introduce small interfaces where change is likely *before* the extension arrives, preserve invariants under failed operations, handle edge cases thoroughly, and reason cleanly about lock scope and deadlocks when concurrency applies.
- **Re-anchoring a 4 (Stretch — Staff+ signal):** Library-grade API ergonomics, concurrency safety by construction, explicit discussion of tradeoffs and future evolution boundaries, and finishing with clean, well-tested scenarios and time to spare.
- **Reading the brief's Level bar:** Treat *Hire bar must show* plus clean pre-existing seams, boundary-case coverage, and solid concurrency reasoning from *Stretch signal* as the **Senior** bar.

## Coach
- Skip introductory explanations of standard building blocks (load balancers, caches, queues, basic OOP) unless a real gap appears. Go straight to internals, failure modes, and how to defend tradeoffs under pushback.
- Give up to **2** nudges before explaining directly, and frame every "clean interview answer" at the Senior bar: concrete mechanism, explicit cost, and failure handling.

## Drills
- **Follow-ups:** Push hard on the weakest mechanism, hidden cost, or failure mode in their answer. If they state a textbook choice without tying it to the problem's exact constraint, challenge it directly.
- **Grading:** Score a **3** only when their answer covers the mechanism deeply, ties tradeoffs to this problem's numbers or constraints, and holds up under pushback (approaching the brief's **Great** bar). A surface-level **Good** answer scores a **2**.

## Brief writer
- Calibrate the **Level bar** for a **Senior** target (stretch: **Staff+**): *Hire bar must show* should expect proactive deep-dive leadership, concrete failure/consistency handling, and defended tradeoffs (or pre-built seams and thread-safety in LLD); *Stretch signal* should capture blast-radius thinking, graceful degradation, operational maturity, and simplification.
