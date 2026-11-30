import {
  createDemoVerdictEngine,
  createVerdictEngine,
} from "./verdict-engine-factory";
import {
  loadLiveVerdictEngineConfiguration,
  type RuntimeEnvironment,
} from "./runtime-configuration";
import type { VerdictEngine } from "./verdict-engine";

export type RuntimeMode = "demo" | "live";

export interface RuntimeVerdictEngineSelection {
  engine: VerdictEngine;
  mode: RuntimeMode;
}

export function createRuntimeVerdictEngine(
  environment: RuntimeEnvironment,
): RuntimeVerdictEngineSelection {
  const configuration = loadLiveVerdictEngineConfiguration(environment);
  if (!configuration) {
    return {
      engine: createDemoVerdictEngine(),
      mode: "demo",
    };
  }

  return {
    engine: createVerdictEngine(configuration),
    mode: "live",
  };
}
