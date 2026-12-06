export function isUnrated(rating: number | null | undefined): boolean {
  return rating == null || rating === 0;
}
