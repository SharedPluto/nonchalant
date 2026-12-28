export function formatSGD(value: number): string {
  if (!Number.isFinite(value)) return '—';
  return `S$${Number.isInteger(value) ? value : value.toFixed(2)}`;
}
