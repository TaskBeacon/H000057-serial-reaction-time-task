import {
  StimBank,
  SubInfo,
  TaskSettings,
  TrialBuilder,
  mountTaskApp,
  next_trial_id,
  parsePsyflowConfig,
  reset_trial_counter,
  set_trial_context,
  type CompiledTrial
} from "psyflow-web";

import { runTrial } from "./src/run_trial";
import {
  buildSrttSchedule,
  resolveTrainingSequence,
  summarizeOverall,
  type BlockRole,
  type SequenceId
} from "./src/utils";

const TASK_ID = "H000057-serial-reaction-time-task";
const TASK_NAME = "Serial Reaction Time Task";
const TASK_DESCRIPTION = "Browser companion for the canonical T000057 Serial Reaction Time Task.";

type TaskSettingsView = TaskSettings & Record<string, unknown>;

async function loadConfig() {
  const configUrl = new URL("./config/config.yaml", import.meta.url);
  const response = await fetch(configUrl);
  if (!response.ok) {
    throw new Error(`Failed to load config: ${response.status} ${response.statusText}`);
  }
  const parsed = parsePsyflowConfig(await response.text(), import.meta.url);
  parsed.stim_config.error_tone = {
    type: "sound",
    file: new URL("./assets/error_tone_500hz_100ms.wav", import.meta.url).href
  };
  return parsed;
}

function createInstructionTrial(stimBank: StimBank): CompiledTrial {
  const trial = new TrialBuilder({
    trial_id: "instruction",
    block_id: "instruction",
    trial_index: -1,
    condition: "instruction"
  });
  const unit = trial.unit("instruction").addStim(stimBank.get("instruction_text"));
  set_trial_context(unit, {
    trial_id: trial.trial_id,
    phase: "instruction",
    deadline_s: null,
    valid_keys: ["space"],
    block_id: "instruction",
    condition_id: "instruction",
    task_factors: { phase: "instruction" },
    stim_id: "instruction_text"
  });
  unit.waitAndContinue({ keys: ["space"] });
  return trial.build();
}

function createBreakTrial(stimBank: StimBank, blockNum: number, totalBlocks: number): CompiledTrial {
  const trial = new TrialBuilder({
    trial_id: `block_break_${blockNum}`,
    block_id: `block_break_${blockNum}`,
    trial_index: -1,
    condition: "block_break"
  });
  const unit = trial.unit("block_break").addStim(
    stimBank.get_and_format("block_break_text", { block_num: blockNum, total_blocks: totalBlocks })
  );
  set_trial_context(unit, {
    trial_id: trial.trial_id,
    phase: "block_break",
    deadline_s: null,
    valid_keys: ["space"],
    block_id: String(trial.block_id),
    condition_id: "block_break",
    task_factors: { phase: "block_break", block_num: blockNum, total_blocks: totalBlocks },
    stim_id: "block_break_text"
  });
  unit.waitAndContinue({ keys: ["space"] });
  return trial.build();
}

function createGoodbyeTrial(stimBank: StimBank): CompiledTrial {
  const trial = new TrialBuilder({
    trial_id: "good_bye",
    block_id: "good_bye",
    trial_index: 9999,
    condition: "good_bye"
  });
  const unit = trial.unit("good_bye").addStim((_, runtime) => {
    const summary = summarizeOverall(runtime.getReducedRows());
    return stimBank.get_and_format("good_bye_text", summary);
  });
  set_trial_context(unit, {
    trial_id: trial.trial_id,
    phase: "good_bye",
    deadline_s: null,
    valid_keys: ["space"],
    block_id: "good_bye",
    condition_id: "good_bye",
    task_factors: { phase: "good_bye" },
    stim_id: "good_bye_text"
  });
  unit.waitAndContinue({ keys: ["space"] });
  return trial.build();
}

function stringList(value: unknown, fallback: string[]): string[] {
  return Array.isArray(value) ? value.map(String) : fallback;
}

function buildTrials(settings: TaskSettingsView, stimBank: StimBank): CompiledTrial[] {
  reset_trial_counter();
  const previewEnabled = settings.preview_enabled === true;
  const blockRoles = stringList(
    previewEnabled ? settings.preview_block_roles : settings.block_roles,
    ["training", "transfer", "recovery"]
  ) as BlockRole[];
  const responseKeys = stringList(settings.response_keys, ["d", "f", "j", "k"]).map((key) => key.toLowerCase());
  const sequences = (settings.sequences ?? {}) as Record<string, unknown>;
  const repetitions = Math.max(
    1,
    Number(
      previewEnabled
        ? settings.preview_sequence_repetitions ?? 1
        : settings.sequence_repetitions ?? 8
    )
  );
  const trainingSequence = resolveTrainingSequence(settings.subject_id) as SequenceId;
  const trials: CompiledTrial[] = [createInstructionTrial(stimBank)];

  for (const [blockIdx, blockRole] of blockRoles.entries()) {
    const blockId = `block_${String(blockIdx + 1).padStart(2, "0")}_${blockRole}`;
    const schedule = buildSrttSchedule({
      blockRole,
      trainingSequenceId: trainingSequence,
      sequences,
      sequenceRepetitions: repetitions,
      responseKeys
    });
    for (const [trialIndex, condition] of schedule.entries()) {
      const trial = new TrialBuilder({
        trial_id: next_trial_id(),
        block_id: blockId,
        trial_index: trialIndex,
        condition: condition.condition_id
      });
      runTrial(trial, condition, {
        settings,
        stimBank,
        blockIdx,
        blockRole,
        blockTrialCount: schedule.length
      });
      trials.push(trial.build());
    }
    if (blockIdx < blockRoles.length - 1) {
      trials.push(createBreakTrial(stimBank, blockIdx + 1, blockRoles.length));
    }
  }

  trials.push(createGoodbyeTrial(stimBank));
  return trials;
}

export async function main(root: HTMLElement): Promise<unknown> {
  const parsed = await loadConfig();
  const settings = TaskSettings.from_dict(parsed.task_config) as TaskSettingsView;
  settings.triggers = parsed.trigger_config;
  const subInfo = new SubInfo(parsed.subform_config);
  const stimBank = new StimBank(parsed.stim_config);

  return mountTaskApp({
    root,
    task_id: TASK_ID,
    task_name: TASK_NAME,
    task_description: TASK_DESCRIPTION,
    settings,
    subInfo,
    stimBank,
    buildTrials: () => buildTrials(settings, stimBank)
  });
}

export default main;
