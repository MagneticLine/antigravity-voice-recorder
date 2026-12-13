import { cp, mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const configRoot = join(process.env.USERPROFILE || process.env.HOME || homedir(), '.gemini', 'config');
const destination = join(configRoot, 'plugins', 'voice-recorder');

await mkdir(join(destination, 'src'), { recursive: true });
await mkdir(join(destination, 'assets'), { recursive: true });

await Promise.all([
  cp(join(repositoryRoot, 'plugin.json'), join(destination, 'plugin.json'), { force: true }),
  cp(join(repositoryRoot, 'mcp_config.json'), join(destination, 'mcp_config.json'), { force: true }),
  cp(join(repositoryRoot, 'assets'), join(destination, 'assets'), { recursive: true, force: true }),
  cp(join(repositoryRoot, 'src'), join(destination, 'src'), { recursive: true, force: true }),
]);

process.stdout.write(`Installed voice-recorder to ${destination}\n`);
