import {
  TrialBuilder,
  set_trial_context,
  type StimBank,
  type TaskSettings,
  type TrialSnapshot
} from "psyflow-web";

import type { SrttTrialSpec } from "./utils";

type SrttSettings = TaskSettings & Record<string, unknown>;

type RunTrialOptions = {
  settings: SrttSettings;
  stimBank: StimBank;
  blockIdx: number;
  blockRole: SrttTrialSpec["block_role"];
  blockTrialCount: number;
};

const BOX_IDS = ["box_1", "box_2", "box_3", "box_4"];

function numberSetting(settings: SrttSettings, key: string, fallback: number): number {
  const parsed = Number(settings[key]);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function triggerCode(triggers: Record<string, unknown>, key: string, fallback: number): number {
  const parsed = Number(triggers[key]);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function addBoxes(unit: ReturnType<TrialBuilder["unit"]>, stimBank: StimBank): void {
  for (const boxId of BOX_IDS) {
    unit.addStim(stimBank.get(boxId));
  }
}

function unitDuration(snapshot: TrialSnapshot, unitLabel: string): number {
  const value = Number(snapshot.units[unitLabel]?.duration);
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}

export function runTrial(
  trial: TrialBuilder,
  condition: SrttTrialSpec,
  options: RunTrialOptions
): TrialBuilder {
  const blockNum = options.blockIdx + 1;
  const blockId = trial.block_id ?? `block_${String(blockNum).padStart(2, "0")}_${condition.block_role}`;
  const responseKeys = Array.isArray(options.settings.response_keys)
    ? options.settings.response_keys.map((key) => String(key).toLowerCase())
    : ["d", "f", "j", "k"];
  const responseTimeout = numberSetting(options.settings, "response_timeout_s", 5);
  const rsiDuration = numberSetting(options.settings, "rsi_duration_s", 0.25);
  const errorToneDuration = numberSetting(options.settings, "error_tone_duration_s", 0.1);
  const errorRsiDuration = Math.max(0, rsiDuration - errorToneDuration);
  const correctKey = condition.correct_key;
  const targetId = `target_${condition.target_location}`;
  const triggers = (options.settings.triggers ?? {}) as Record<string, unknown>;
  const factors = {
    block_role: condition.block_role,
    sequence_id: condition.sequence_id,
    training_sequence_id: condition.training_sequence_id,
    sequence_position: condition.sequence_position,
    sequence_repetition: condition.sequence_repetition,
    target_location: condition.target_location,
    correct_key: correctKey,
    trial_index_in_block: condition.trial_index_in_block
  };

  trial.setTrialState("block_id", blockId);
  trial.setTrialState("block_idx", options.blockIdx);
  trial.setTrialState("block_num", blockNum);
  trial.setTrialState("block_role", condition.block_role);
  trial.setTrialState("condition", condition.condition_id);
  trial.setTrialState("condition_id", condition.condition_id);
  trial.setTrialState("block_trial_count", options.blockTrialCount);
  for (const [key, value] of Object.entries(factors)) {
    trial.setTrialState(key, value);
  }

  const target = trial.unit("target_response");
  addBoxes(target, options.stimBank);
  target.addStim(options.stimBank.get(targetId));
  set_trial_context(target, {
    trial_id: trial.trial_id,
    phase: "target_response",
    deadline_s: responseTimeout,
    valid_keys: responseKeys,
    block_id: blockId,
    condition_id: condition.condition_id,
    task_factors: factors,
    stim_id: [...BOX_IDS, targetId].join("+")
  });
  target.captureResponse({
    keys: responseKeys,
    duration: responseTimeout,
    correct_keys: [correctKey],
    terminate_on_response: true,
    onset_trigger: triggerCode(triggers, "target_onset", 21),
    response_trigger: Object.fromEntries(
      responseKeys.map((key) => [key, triggerCode(triggers, `response_${key}`, 0)])
    ),
    timeout_trigger: triggerCode(triggers, "response_timeout", 35)
  });

  const correctRsi = trial
    .unit("correct_rsi")
    .when((snapshot: TrialSnapshot) => snapshot.units.target_response?.response === correctKey);
  addBoxes(correctRsi, options.stimBank);
  set_trial_context(correctRsi, {
    trial_id: trial.trial_id,
    phase: "rsi",
    deadline_s: rsiDuration,
    valid_keys: [],
    block_id: blockId,
    condition_id: condition.condition_id,
    task_factors: factors,
    stim_id: BOX_IDS.join("+")
  });
  correctRsi.show({
    duration: rsiDuration,
    onset_trigger: triggerCode(triggers, "rsi_onset", 41)
  });

  const errorTone = trial
    .unit("error_tone")
    .when((snapshot: TrialSnapshot) => snapshot.units.target_response?.response !== correctKey);
  addBoxes(errorTone, options.stimBank);
  errorTone.addStim(options.stimBank.get("error_tone"));
  set_trial_context(errorTone, {
    trial_id: trial.trial_id,
    phase: "error_tone",
    deadline_s: errorToneDuration,
    valid_keys: [],
    block_id: blockId,
    condition_id: condition.condition_id,
    task_factors: factors,
    stim_id: [...BOX_IDS, "error_tone"].join("+")
  });
  errorTone.show({
    duration: errorToneDuration,
    onset_trigger: triggerCode(triggers, "error_tone_onset", 40)
  });

  const errorRsi = trial
    .unit("error_rsi")
    .when((snapshot: TrialSnapshot) => snapshot.units.target_response?.response !== correctKey);
  addBoxes(errorRsi, options.stimBank);
  set_trial_context(errorRsi, {
    trial_id: trial.trial_id,
    phase: "rsi",
    deadline_s: errorRsiDuration,
    valid_keys: [],
    block_id: blockId,
    condition_id: condition.condition_id,
    task_factors: factors,
    stim_id: BOX_IDS.join("+")
  });
  errorRsi.show({
    duration: errorRsiDuration,
    onset_trigger: triggerCode(triggers, "rsi_onset", 41)
  });

  trial.finalize((snapshot, _runtime, helpers) => {
    const responseState = snapshot.units.target_response ?? {};
    const responseKey = typeof responseState.response === "string" ? responseState.response : null;
    const responseRt = typeof responseState.rt === "number" && Number.isFinite(responseState.rt) ? responseState.rt : null;
    const responseCorrect = responseKey === correctKey;
    const responseTimeout = responseKey == null;
    const phaseSequence = responseCorrect
      ? ["target_response", "correct_rsi"]
      : ["target_response", "error_tone", "error_rsi"];
    const totalElapsed = phaseSequence.reduce((sum, label) => sum + unitDuration(snapshot, label), 0);

    helpers.setTrialState("response_key", responseKey);
    helpers.setTrialState("response_rt_s", responseRt);
    helpers.setTrialState("response_correct", responseCorrect);
    helpers.setTrialState("response_timeout", responseTimeout);
    helpers.setTrialState("target_hit", responseCorrect ? 1 : 0);
    helpers.setTrialState("target_rt", responseRt);
    helpers.setTrialState("error_feedback", !responseCorrect);
    helpers.setTrialState("phase_sequence_json", JSON.stringify(phaseSequence));
    helpers.setTrialState("phase_count", phaseSequence.length);
    helpers.setTrialState("total_elapsed_s", totalElapsed);
  });

  return trial;
}

export { runTrial as run_trial };

export default runTrial;
