import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

export const backendRoot = path.resolve(process.env.LANGFENS_BACKEND_ROOT ?? "../Project_Langfens_Microservice");
const cache = path.resolve("node_modules/.cache/langfens-reading-contract");
export const graderDll = path.join(cache, "runner/GraderFixture.dll");

/** Compile actual backend sources, with every build artifact kept in the frontend cache. */
export default function buildGrader() {
  const project = path.join(backendRoot, "services/generation-harness/test/dotnet-contract/GraderFixture.csproj");
  const common = [project, "--artifacts-path", cache, "--verbosity", "quiet", "-p:NuGetAudit=false"];
  const options = { encoding: "utf8" as const, timeout: 120_000, env: {
    ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: "1", DOTNET_SKIP_FIRST_TIME_EXPERIENCE: "1", GENERATION_HARNESS_OFFLINE: "1",
  } };
  const build = () => execFileSync("dotnet", ["build", ...common, "--no-restore", "--output", path.dirname(graderDll)], options);
  try { build(); }
  catch {
    // Empty sources guarantee cached-package-only restore: never contact NuGet/providers.
    mkdirSync(cache, { recursive: true });
    const config = path.join(cache, "NuGet.Config");
    writeFileSync(config, '<?xml version="1.0" encoding="utf-8"?><configuration><packageSources><clear /></packageSources></configuration>');
    execFileSync("dotnet", ["restore", ...common, "--configfile", config], options);
    build();
  }
}
