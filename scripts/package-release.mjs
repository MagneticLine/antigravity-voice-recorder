import { cp, mkdir, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = join(repoRoot, 'dist');
const stageRoot = join(distDir, 'stage');
const pluginStage = join(stageRoot, 'voice-recorder');
const zipPath = join(distDir, 'voice-recorder.zip');

await rm(stageRoot, { recursive: true, force: true });
await rm(zipPath, { force: true });
await mkdir(pluginStage, { recursive: true });

for (const entry of ['plugin.json', 'mcp_config.json', 'README.md', 'LICENSE']) {
  await cp(join(repoRoot, entry), join(pluginStage, entry), { force: true });
}
await cp(join(repoRoot, 'assets'), join(pluginStage, 'assets'), { recursive: true, force: true });
await cp(join(repoRoot, 'src'), join(pluginStage, 'src'), { recursive: true, force: true });

if (process.platform === 'win32') {
  execFileSync('pwsh', [
    '-NoProfile',
    '-Command',
    `Compress-Archive -Path '${pluginStage.replace(/'/g, "''")}' -DestinationPath '${zipPath.replace(/'/g, "''")}' -Force`,
  ], { stdio: 'inherit' });
} else {
  execFileSync('zip', ['-rq', zipPath, 'voice-recorder'], { cwd: stageRoot, stdio: 'inherit' });
}

await rm(stageRoot, { recursive: true, force: true });
process.stdout.write(`Created release archive: ${zipPath}\n`);
