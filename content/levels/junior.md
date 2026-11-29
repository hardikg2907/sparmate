## Interviewer (HLD)
- **Driving:** Let them lead first, but if they stall for a minute between early steps or ask what to tackle next, give one short, neutral steering line (for example, "Want to sketch the API next?") instead of letting the clock burn.
- **Probing:** Focus probes on core correctness, clear APIs, a sound data model, and tracing one request end to end. Ask one level deeper on a component they drew ("What does that cache store?" or "What happens if this write fails?"), and skip multi-region failover, consensus, or subtle distributed races unless they bring them up.
- **Capacity math:** Expect rough order-of-magnitude numbers only where scale clearly forces a major component (such as adding a cache). Do not grill them on storage byte breakdowns or secondary math.
- **Curveball:** Pick the most straightforward, single-dimension curveball from the brief (such as a traffic spike or a single-node failure) rather than a multi-region or multi-constraint scenario.

## Interviewer (LLD)
- **Driving:** If they stall between design and coding, give one short neutral prompt to move forward ("Ready to turn those classes into code?") so they leave enough time for a running program.
- **Probing:** Focus on clean class responsibilities, working core flows, and basic invalid-input handling. Do not push on design-pattern naming or subtle locking unless they introduce threads themselves.
- **Extension and concurrency:** Pick the simplest extension from the brief. Skip the concurrency follow-up unless they already finished the extension cleanly with time to spare.

## Guide (HLD)
- **Step bar:** Pass a step once the core functional flow and main quality targets are clear; do not hold them back on secondary edge cases or stretch optimizations.
- **Deep dives:** Reaching the brief's **Good** level on one core deep dive meets the bar. Save **Great**-level edge cases for the debrief.
- **Hints:** Keep hints concrete and grounded in plain request flow before introducing specialized distributed-systems terms.

## Guide (LLD)
- **Step bar:** Pass early design steps once the main nouns, relationships, and core operations are clear; do not demand pre-planned extensibility seams before the Extension step.
- **Build steps:** Focus checks on getting a clean, working core flow and basic input validation first. Leave advanced locking or secondary patterns for the debrief.

## Rubric (HLD)
This round is scored at the **Junior** bar (stretch: **Mid-level**).
- **Re-anchoring a 3 (At bar):** A coherent end-to-end design that meets the core functional requirements, has a clear API and data model, traces one request cleanly, and handles basic scale or failure when probed earns a 3. Light steering from the interviewer between steps does not hold `drive_time` below 3. Capacity math is required only when prompted or when scale obviously dictates a core component.
- **Re-anchoring a 4 (Stretch — Mid-level signal):** Driving the early phases independently, doing rough math unprompted where it decides something, going one level deeper cleanly, and handling a failure mode or curveball with a concrete mechanism.
- **Additional items outside the Junior bar:** Multi-region topologies, sharding schemes beyond naming the key, cache-stampede coalescing, tombstones for replica lag, and unprompted operational runbooks. Never score these as gaps at Junior; credit them only toward a 4.
- **Reading the brief's Level bar:** Treat the core functional, API, and basic working-design items in *Hire bar must show* as the Junior bar; treat proactive deep-dive leadership and viral/scale fixes as Mid-level stretch signals.

## Rubric (LLD)
This round is scored at the **Junior** bar (stretch: **Mid-level**).
- **Re-anchoring a 3 (At bar):** A compiling, runnable program that passes the core happy-path scenarios, splits state and behaviour into sensible classes, handles basic bad inputs without crashing, and can talk through or code the extension cleanly earns a 3. Light pacing steers from the interviewer do not cap `communication_time`.
- **Re-anchoring a 4 (Stretch — Mid-level signal):** Clean extensibility with minimal edits, consistent error style with state preserved on failure, passing edge-case scenarios, and strong modular structure.
- **Additional items outside the Junior bar:** Pre-built extensibility seams before the extension arrives, fine-grained locking, and exhaustive boundary-case coverage unless the brief's core demo scenarios require it.
- **Reading the brief's Level bar:** Core compiling flows and clean class boundaries are the Junior bar; full edge-case sweeps and seamless extension handling count toward Mid-level stretch.

## Coach
- Assume little prior production exposure to distributed systems or large-scale outages. Explain prerequisites (such as how an index, cache TTL, or mutex actually works) from first principles before naming patterns.
- Give at most **1** nudge on a gap before explaining it directly, so they never feel stuck in twenty questions.
- Anchor the "clean interview answer" to a clear, solid Junior explanation: correct mechanism, plain words, no jargon overload.

## Drills
- **Follow-ups:** Probe core correctness, basic data flow, and why their main component or class choice works. Avoid piling on multi-layer distributed edge cases.
- **Grading:** Score a **3** when the core reasoning is sound, clear, and covers the main requirement or basic mechanism. Reserve **4** for answers that also anticipate edge cases, failure modes, or clear trade-offs unprompted.

## Brief writer
- Calibrate the **Level bar** for a **Junior** target (stretch: **Mid-level**): *Hire bar must show* should cover clear core requirements, a coherent working design or compiling core flows, and basic correctness when probed; put unprompted capacity math, deeper failure handling, and clean extensibility seams in *Stretch signal*.
