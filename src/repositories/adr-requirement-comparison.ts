export function isAdrRequirementConflict(
  requiredValue: string,
  proposedValue: string,
): boolean {
  return requiredValue !== proposedValue;
}
