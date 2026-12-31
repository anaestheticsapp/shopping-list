export function cleanItemName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function normalizeItemKey(raw: string): string {
  return cleanItemName(raw).toLowerCase();
}
