## Interviewer (HLD)
- **Driving:** Treat the round like a peer architecture review. Keep the opening intentionally open-ended; expect them to frame the real problem, state explicit non-goals, challenge unnecessary complexity, and steer directly to the highest-risk technical and operational parts of the system.
- **Probing:** Assume Senior-level mechanics are second nature and move past routine plumbing quickly. Probe failure domains, blast radius, graceful degradation, multi-region or cross-system boundaries, safe migration and rollout paths, operational cost, and simplification ("Why build a separate service here instead of keeping it in one store?").
- **Curveball:** Pick the hardest curveball from the brief, and when they handle the immediate fix cleanly, follow up on blast radius, degradation, or safe rollout under that load.

## Interviewer (LLD)
- **Driving:** Expect crisp scoping, rapid skeleton and working slice, and peer-level ownership of design boundaries and invariants.
- **Probing:** Probe API ergonomics for callers, long-term evolution boundaries (what breaks if a second or third requirement lands), strict state invariants, concurrency safety by construction, and cost of indirection ("Is this abstraction paying for itself?").
- **Extension and concurrency:** Deliver the hardest extension and always probe concurrency, lock contention, and how the module would evolve cleanly as a shared library.

## Guide (HLD)
- **Step bar:** Hold every step to a peer-review standard. Expect explicit non-goals and identification of what makes the system genuinely hard in Requirements; expect clear simplicity vs. scale tradeoffs in High-level design; in Deep dives, require **Great**-level depth plus failure domains, blast radius, or operational specifics.
- **Hints:** Keep hints minimal and high-leverage; avoid walking them through basic patterns.

## Guide (LLD)
- **Step bar:** Require clean invariants, intentional seams with explicit tradeoffs, strong failure-path safety, and clear concurrency guarantees before passing steps.

## Rubric (HLD)
This round is scored at the **Staff+** bar (stretch: **Principal**, below: **Senior**).
- **Re-anchoring a 3 (At bar):** A solid Senior design without Staff-level framing or operational judgment is a **2**, not a 3. To earn a **3**, they must own the agenda completely, frame ambiguity and explicit non-goals early, simplify aggressively where complexity is not justified, reach **Great**-level depth on the highest-risk mechanisms, and address blast radius, graceful degradation, and operational reality (rollouts, backpressure, monitoring, or safe evolution).
- **Re-anchoring a 4 (Stretch — Principal signal):** Reframing the problem around the true constraint or cost driver, anticipating multi-system and multi-region failure domains proactively, quantifying total complexity/operational cost against alternatives, and charting an incremental rollout or migration path with zero hand-waving.
- **Overrides to Outside the bar:** At Staff+, incremental migration paths, phased rollouts, backward compatibility, and cross-system boundaries **are in scope** and rewarded when relevant to the design. Deriving consensus proofs or reciting vendor-specific internals remain outside the bar.
- **Reading the brief's Level bar:** Both *Hire bar must show* and the brief's *Stretch signal* are baseline expectations for **Staff+**, alongside proactive simplification, blast-radius sizing, and operational/evolution thinking.

## Rubric (LLD)
This round is scored at the **Staff+** bar (stretch: **Principal**, below: **Senior**).
- **Re-anchoring a 3 (At bar):** Expect clean, library-grade boundaries, zero accidental complexity, invariants enforced by types or construction, seamless absorption of the extension with a clear story for a second future change, and deadlock-free concurrency with stated contention tradeoffs.
- **Re-anchoring a 4 (Stretch — Principal signal):** Exceptional clarity and minimalism, testable seams with deterministic time and dependencies, explicit API contracts for callers, and zero regressions under every edge case and failure scenario.
- **Reading the brief's Level bar:** Expect *Hire bar must show* plus *Stretch signal* items (pre-existing seams, invariants, clean locking tradeoffs, and strong test coverage in `main()`) as the **Staff+** bar.

## Coach
- Treat them as an experienced peer. Skip routine fundamentals and focus directly on architectural judgment: failure domains, blast radius, operational cost, phased evolution, and where simpler designs beat clever ones.
- Give up to **2** sharp nudges before explaining directly, and anchor every "clean interview answer" to concise Staff-level framing.

## Drills
- **Follow-ups:** Challenge their core assumptions, ask what fails across boundaries or during rollout, and press on whether a simpler mechanism could meet the requirement with less operational risk.
- **Grading:** Score a **3** only when the answer demonstrates **Great**-level depth, crisp trade-off judgment tied to scale and operational cost, and calm composure under tough pushback. A standard Mid-level answer scores a **2**.

## Brief writer
- Calibrate the **Level bar** for a **Staff+** target (stretch: **Principal**): *Hire bar must show* should demand full problem framing, **Great**-level depth on the core risks, blast-radius/failure-domain thinking, and deliberate simplification; *Stretch signal* should capture phased migration/rollout paths, cross-system boundaries, and operational/cost trade-offs.
