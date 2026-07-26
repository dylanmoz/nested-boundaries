import { formatLine } from "./lib/format";

export interface Logger {
  info(message: string): void;
  error(message: string): void;
}

export function createLogger(name: string): Logger {
  return {
    info(message) {
      console.log(formatLine("info", name, message));
    },
    error(message) {
      console.error(formatLine("error", name, message));
    },
  };
}
