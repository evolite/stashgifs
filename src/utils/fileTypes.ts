export const DEFAULT_FILE_TYPES = ['.jpg', '.png', '.gif', '.mp4', '.m4v', '.webm'];
export const ALL_FILE_TYPES = '*';

export function allowsAllFileTypes(fileTypes: string[] | undefined): boolean {
  return !!fileTypes?.includes(ALL_FILE_TYPES);
}

export function parseFileTypes(text: string): string[] {
  const tokens = text.split(',').map((ext) => ext.trim()).filter((ext) => ext.length > 0);
  if (tokens.length === 0 || tokens.some((ext) => ext === ALL_FILE_TYPES || ext.toLowerCase() === 'all')) return [ALL_FILE_TYPES];
  return tokens.map((ext) => ext.startsWith('.') ? ext : `.${ext}`);
}

export function formatFileTypes(fileTypes: string[] | undefined): string {
  if (allowsAllFileTypes(fileTypes)) return 'all';
  return (fileTypes || DEFAULT_FILE_TYPES).map((ext) => ext.replace(/^\./, '')).join(', ');
}
