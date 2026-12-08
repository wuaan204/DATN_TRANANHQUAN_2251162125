// ============================================================
// Helper dùng chung: tính số ngày khách chưa tương tác
// ============================================================

// Tính số ngày kể từ lần tương tác gần nhất (làm tròn xuống, tối thiểu 0)
export function calcInactiveDays(lastInteractionAt: Date | string): number {
  const elapsedMs = Date.now() - new Date(lastInteractionAt).getTime();
  return Math.max(0, Math.floor(elapsedMs / 86_400_000));
}
