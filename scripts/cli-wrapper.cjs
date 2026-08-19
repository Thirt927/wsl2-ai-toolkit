// claude-wsl bridge: Claudian (Windows) -> wsl.exe -> Claude Code in WSL2
// Point Claudian's "Claude CLI path" to this file: C:\Users\<you>\claude-wsl\cli-wrapper.cjs
//
// NOTE: this is the desensitized version for the public repo. Replace the
// `<you>` / `<user>` placeholders below with your real values before use.
//
// Optional env overrides (set in Claudian -> Environment):
//   CLAUDE_WSL_DISTRO  = WSL distro name (default: Ubuntu)
//   CLAUDE_WSL_CLAUDE  = path to claude in WSL (default: /home/<user>/.local/bin/claude)
//   CLAUDE_WSL_DEBUG   = 1 to print debug info to stderr
const { spawn } = require('child_process');

const DISTRO = process.env.CLAUDE_WSL_DISTRO || 'Ubuntu';
const CLAUDE = process.env.CLAUDE_WSL_CLAUDE || '/home/<user>/.local/bin/claude';

// Convert Windows cwd (D:\vault) to WSL path (/mnt/d/vault) so claude runs in the vault
function toWslPath(winPath) {
  const m = /^([A-Za-z]):[\\/]?(.*)$/.exec(winPath);
  if (!m) return winPath.replace(/\\/g, '/');
  return `/mnt/${m[1].toLowerCase()}/${m[2].replace(/\\/g, '/')}`;
}

const wslCwd = toWslPath(process.cwd());
const args = process.argv.slice(2);

if (process.env.CLAUDE_WSL_DEBUG) {
  console.error(`[claude-wsl] cwd=${wslCwd} args=${JSON.stringify(args)}`);
}

// wsl.exe forwards the Windows environment to WSL, so ANTHROPIC_* vars from
// Claudian's Environment settings reach claude automatically.
const child = spawn('wsl.exe', ['-d', DISTRO, '--cd', wslCwd, '-e', CLAUDE, ...args], {
  stdio: 'inherit',
  env: process.env,
});

child.on('error', (err) => {
  console.error(`[claude-wsl] failed to spawn wsl.exe: ${err.message}`);
  process.exit(1);
});
child.on('exit', (code, signal) => {
  process.exit(code === null ? 1 : code);
});
