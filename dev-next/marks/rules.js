export const scoreHint='分數範圍為 -100～+999，最多兩位小數。也可填「缺考」或留白。';

export function validMark(value) {
  if (value === '' || value === '缺考') return true;
  if (typeof value !== 'string' || value.length > 24 || !/^[+-]?\d+(?:\.\d{1,2})?$/.test(value)) return false;
  const score = Number(value);
  return score >= -100 && score <= 999;
}

// A pre-0.7.1 value can be shown and corrected. Never accept it as a new entry.
export function readableMark(value) {
  return validMark(value) || (typeof value === 'string' && value.length <= 24 && /^\d+(?:\.\d+)?$/.test(value));
}
