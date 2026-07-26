export function formatLine(level: string, name: string, message: string): string {
  return `[${level}] ${name}: ${message}`;
}
