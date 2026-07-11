# SRTT Python/Web Alignment Matrix

Canonical source: `T000057-serial-reaction-time-task`

| Contract | Python T000057 | Web H000057 | Status |
|---|---|---|---|
| Slug/title | `serial-reaction-time-task` / Serial Reaction Time Task | Same | Aligned |
| Participant assignment | Odd subject ID = SOC1; even = SOC2 | Same | Aligned |
| SOC1 | `342312143241` | Same | Aligned |
| SOC2 | `341243142132` | Same | Aligned |
| Block roles | Training, transfer, recovery | Same roles | Aligned |
| Canonical metadata | 15 x 96 trials | 15 x 96 trials in task config | Aligned |
| Runtime preview | Not applicable | Explicit override: 3 x 12 trials | Intentional preview-only difference |
| Spatial mapping | D/F/J/K left to right | Same | Aligned |
| Response window | 5.0 s | 5.0 s | Aligned |
| Correct branch | Target response -> 250 ms RSI | Same | Aligned |
| Error/timeout branch | 100 ms tone -> 150 ms RSI | Same | Aligned |
| Error tone | 500 Hz, 100 ms WAV | Same asset | Aligned |
| Correctness | Response equals scheduled key | Same | Aligned |
| Timeout | Null response after deadline | Same | Aligned |
| Reduced row | One logical row per trial | Same | Aligned |
| Core output fields | Condition, role, sequence, position, location, key, RT, correct, timeout | Same | Aligned |
| Controller | None | None | Aligned |
| Hardware triggers | Runtime trigger map | Browser event/runtime path; no physical device | Intentional web difference |

No task file imports jsPsych directly. Browser shell, fullscreen, cursor policy, force quit, and export remain owned by `psyflow-web`.
