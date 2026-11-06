export function changedFields(
  before: Record<string, unknown>,
  patch: Record<string, unknown>,
) {
  const comparable = (value: unknown) =>
    value instanceof Date ? value.toISOString() : value;
  return Object.keys(patch).filter(
    (key) =>
      patch[key] !== undefined &&
      comparable(before[key]) !== comparable(patch[key]),
  );
}
