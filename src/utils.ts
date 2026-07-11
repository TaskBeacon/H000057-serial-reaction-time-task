export type BlockRole = "training" | "transfer" | "recovery";
export type SequenceId = "soc1" | "soc2";

export type SrttTrialSpec = {
  condition_id: string;
  block_role: BlockRole;
  sequence_id: SequenceId;
  training_sequence_id: SequenceId;
  sequence_position: number;
  sequence_repetition: number;
  target_location: number;
  correct_key: string;
  trial_index_in_block: number;
};

function numericSubjectId(value: unknown): number {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (digits.length > 0) {
    return Number(digits);
  }
  let hash = 2166136261;
  for (const character of String(value ?? "")) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function resolveTrainingSequence(subjectId: unknown): SequenceId {
  return numericSubjectId(subjectId) % 2 === 1 ? "soc1" : "soc2";
}

function normalizeSequence(value: unknown, sequenceId: SequenceId): number[] {
  const values = Array.isArray(value)
    ? value.map(Number)
    : String(value ?? "")
        .trim()
        .split("")
        .map(Number);
  if (values.length !== 12 || values.some((location) => ![1, 2, 3, 4].includes(location))) {
    throw new Error(`${sequenceId} must contain exactly 12 locations from 1 to 4`);
  }
  return values;
}

export function buildSrttSchedule(options: {
  blockRole: BlockRole;
  trainingSequenceId: SequenceId;
  sequences: Record<string, unknown>;
  sequenceRepetitions: number;
  responseKeys: string[];
}): SrttTrialSpec[] {
  if (options.responseKeys.length !== 4) {
    throw new Error("SRTT requires exactly four spatial response keys");
  }
  const alternate: SequenceId = options.trainingSequenceId === "soc1" ? "soc2" : "soc1";
  const sequenceId = options.blockRole === "transfer" ? alternate : options.trainingSequenceId;
  const sequence = normalizeSequence(options.sequences[sequenceId], sequenceId);
  const repetitions = Math.max(1, Math.floor(Number(options.sequenceRepetitions) || 1));
  const schedule: SrttTrialSpec[] = [];

  for (let repetitionIndex = 0; repetitionIndex < repetitions; repetitionIndex += 1) {
    for (let positionIndex = 0; positionIndex < sequence.length; positionIndex += 1) {
      const targetLocation = sequence[positionIndex];
      schedule.push({
        condition_id: `${options.blockRole}_${sequenceId}`,
        block_role: options.blockRole,
        sequence_id: sequenceId,
        training_sequence_id: options.trainingSequenceId,
        sequence_position: positionIndex + 1,
        sequence_repetition: repetitionIndex + 1,
        target_location: targetLocation,
        correct_key: String(options.responseKeys[targetLocation - 1]).trim().toLowerCase(),
        trial_index_in_block: schedule.length + 1
      });
    }
  }
  return schedule;
}

function finiteNumber(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function mean(values: number[]): number {
  return values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : Number.NaN;
}

export function summarizeOverall(rows: Array<Record<string, unknown>>): Record<string, number> {
  const trials = rows.filter((row) => finiteNumber(row.target_location) != null);
  const correct = trials.filter((row) => row.response_correct === true);
  const correctRts = correct
    .map((row) => finiteNumber(row.response_rt_s))
    .filter((value): value is number => value != null);
  const blockRts = new Map<number, number[]>();
  const blockRoles = new Map<number, string>();

  for (const row of trials) {
    const blockNum = finiteNumber(row.block_num);
    if (blockNum != null) {
      blockRoles.set(blockNum, String(row.block_role ?? ""));
    }
  }
  for (const row of correct) {
    const blockNum = finiteNumber(row.block_num);
    const rt = finiteNumber(row.response_rt_s);
    if (blockNum != null && rt != null) {
      blockRts.set(blockNum, [...(blockRts.get(blockNum) ?? []), rt]);
    }
  }

  const transferBlock = [...blockRoles.entries()].find(([, role]) => role === "transfer")?.[0] ?? null;
  const transferMean = transferBlock == null ? Number.NaN : mean(blockRts.get(transferBlock) ?? []);
  const priorMean = transferBlock == null ? Number.NaN : mean(blockRts.get(transferBlock - 1) ?? []);
  const recoveryMean = transferBlock == null ? Number.NaN : mean(blockRts.get(transferBlock + 1) ?? []);
  const totalElapsedS = trials.reduce((sum, row) => sum + (finiteNumber(row.total_elapsed_s) ?? 0), 0);

  return {
    trial_count: trials.length,
    correct_count: correct.length,
    accuracy: trials.length > 0 ? correct.length / trials.length : 0,
    mean_correct_rt_ms: mean(correctRts) * 1000,
    transfer_cost_ms: (transferMean - priorMean) * 1000,
    recovery_ms: (transferMean - recoveryMean) * 1000,
    timeout_rate: trials.length > 0 ? trials.filter((row) => row.response_timeout === true).length / trials.length : 0,
    total_elapsed_min: totalElapsedS / 60
  };
}
