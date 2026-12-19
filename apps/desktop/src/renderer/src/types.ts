import type { MultizenApi } from "../../shared/ipc";

declare global {
  interface Window {
    multizen: MultizenApi;
  }
}

export * from "../../shared/ipc";
