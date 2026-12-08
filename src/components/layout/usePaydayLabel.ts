/** @deprecated The header now uses a fixed service title. Remove legacy callers during feature cleanup. */
export function usePaydayLabel(_label: string) {
  // Compatibility for existing screens while their changes are reviewed independently.
  void _label;
}
