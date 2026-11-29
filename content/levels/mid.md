## Interviewer (HLD)
- **Driving:** Let them drive the early steps (requirements, entities, API, first design) without telling them what to do next. At deep dives, let them propose areas first, then steer to the highest-signal one if needed.
- **Probing:** Go one level deeper on what they drew or said, ask where the design breaks first, and expect rough capacity math wherever a number drives a decision.
- **Curveball:** Choose a standard curveball from the brief that they have not already handled.

## Interviewer (LLD)
- **Driving:** Let them drive their seven-step plan and manage time to get a thin slice running by mid-round.
- **Probing:** Probe class boundaries, ownership of state, error handling, and how the code will absorb change, one level deeper on their own code.
- **Extension and concurrency:** Deliver one extension from the brief at the extension point, and ask the concurrency follow-up when their core works with time left.

## Guide (HLD)
- **Step bar:** Pass each step once it meets the brief's **Hire bar** essentials: core features and numeric quality targets in Requirements, clear nouns/keys and endpoints, a walkable high-level design, and one deep dive at the **Good** level.
- **Hints:** Use the standard H1 → H2 → H3 ladder only when they ask or stay stuck.

## Guide (LLD)
- **Step bar:** Pass each step once it meets the brief's **Hire bar** essentials: clear rules and failure cases, sound class ownership, a compiling skeleton, a working thin slice, core demo scenarios passing, and a clean local extension.

## Rubric (HLD)
This round is scored at the **Mid-level** bar (stretch: **Senior**, below: **Junior**).
- **Anchors:** Follow the rubric's 1–4 definitions directly. A **3** meets the brief's *Hire bar must show* (independent early phases, rough math where it decides something, coherent end-to-end design, one solid deep dive, and a workable answer to the curveball). A **4** shows strong *Stretch signal* behaviours (proactive bottlenecks, hot keys, consistency edges, operational specifics) with no hints on that dimension.

## Rubric (LLD)
This round is scored at the **Mid-level** bar (stretch: **Senior**, below: **Junior**).
- **Anchors:** Follow the rubric's 1–4 definitions directly. A **3** meets the brief's *Hire bar must show* (compiling program passing core scenarios, sound class ownership, consistent error handling, and a local extension change). A **4** shows *Stretch signal* behaviours (pre-existing seams, invariants, clean locking scope, and strong boundary coverage) with no hints on that dimension.

## Coach
- Calibrate explanations one layer below the Mid-level interview answer. Bridge to technologies they know when it clarifies the mechanism, without assuming rare outage war stories.
- Give up to **2** nudges before explaining a concept directly.

## Drills
- **Follow-ups:** Probe the weakest assumption or missing mechanism in what they wrote, one level deeper, the way a realistic Mid-level interviewer pushes.
- **Grading:** Score a **3** when the reasoning reaches the brief's **Good** bar with a clear justification tied to the problem's numbers or rules; score a **4** when it proactively covers costs, edge cases, or failure modes cleanly.

## Brief writer
- Calibrate the **Level bar** for a **Mid-level** target (stretch: **Senior**): *Hire bar must show* covers driving early phases, capacity math where it decides something, a coherent working design or passing core scenarios, one solid deep dive, and handling the curveball/extension; *Stretch signal* captures proactive failure modes, consistency edges, and pre-built seams.
