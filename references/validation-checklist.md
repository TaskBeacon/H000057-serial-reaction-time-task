# SRTT Web Validation Checklist

## Source Review

- [x] Canonical metadata, main flow, config, trial orchestration, sequence generator, and summary logic reviewed.
- [x] Condition set, timing, response mapping, and output semantics identified.

## Procedure Alignment

- [x] SOC1/SOC2 sequence values match.
- [x] Subject-ID counterbalancing matches.
- [x] Training/transfer/recovery role semantics match.
- [x] D/F/J/K response mapping and correctness match.
- [x] Correct and error/timeout stage order match.
- [x] Error tone and RSI durations match.

## Framework Boundary

- [x] No direct jsPsych import.
- [x] `run_trial.ts` is a thin TrialBuilder orchestration layer.
- [x] Sequence generation and summary logic remain pure in `utils.ts`.
- [x] No app shell, Vite config, dist, or per-task node_modules.
- [x] Participant-facing text and static stimuli are config-defined.

## Final Verification

- [x] TAPS web-profile validation passes (5 PASS, 0 WARN, 0 FAIL).
- [x] Shared runner typecheck passes.
- [ ] Shared runner unit tests pass globally (H000057 checks pass; one unrelated H000004 Flanker assertion remains).
- [x] Shared runner production build passes.
- [x] Browser displays four equal boxes with one correctly positioned target.
- [x] Representative correct and error paths complete.
- [x] Reduced export contains one row per SRTT trial with aligned fields.
- [x] Notify workflow targets `TaskBeacon/psyflow-web` with `html-task-updated`.

Browser validation used the production build at 1280 x 720. It completed all 36
preview trials, loaded the hashed error-tone WAV with HTTP 200, exercised one
error and 35 correct responses, and downloaded the 36-row reduced CSV. The
three observed location strings were `342312143241`, `341243142132`, and
`342312143241`, matching training, transfer, and recovery.
