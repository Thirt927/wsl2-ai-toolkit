# WSL2 ▎ 用 Claude Code 构建 Obsidian 知识库

> 一套把 Windows 侧的 Obsidian 库,交给 WSL2 里的 Claude Code 来整理、检索、生成的工作流。核心是一个 40 行的桥接脚本。

---

## 1. 为什么要这样搭

Obsidian 是 Windows 桌面应用,笔记库(一个普通的 markdown 文件夹)放在 Windows 上,用起来最顺手。但要用 AI 整理知识库时,会碰到两个选择:

| 方案 | 优点 | 缺点 |
|---|---|---|
| 在 Windows 上直接跑 Claude Code | 安装简单 | 依赖链要在 Windows 配一遍;遇到代理、git、环境变量问题多;终端交互和文件权限都别扭 |
| 在 WSL2 里跑 Claude Code | 环境干净:git 原生、代理可配、shell 顺手 | Obsidian 在 Windows,库在 Windows 侧,两边隔着一层"两个系统" |

最舒服的组合其实是第三种:**Obsidian 留在 Windows,Claude Code 跑在 WSL2,用一个小桥接脚本把它们连起来。** 好处:

- Claude Code 能直接读写 `D:\vault` 这个库(在 WSL 里看是 `/mnt/d/vault`),Obsidian 实时刷新能看到 AI 改好的笔记。
- WSL2 里的代理、git、CLI 生态全都用得上。
- Windows 侧任何程序(Obsidian 的脚本、Claudian、VS Code 终端)都能通过这个桥接,一键唤起 WSL2 里的 Claude Code,并且自动定位到当前文件夹。

---

## 2. 核心桥接:`cli-wrapper.cjs`

### 2.1 它解决什么问题

当你在 Windows 侧调用 Claude Code 时,默认会去 PATH 里找 `claude`——但我们的 `claude` 装在 WSL2 里,Windows 侧根本找不到。桥接脚本的作用就是:把 Windows 侧的调用,**翻译成一条 `wsl.exe` 命令**,在 WSL2 里把 `claude` 拉起来,同时把当前工作目录转成 WSL 路径传进去。

### 2.2 原理拆解(三句话)

1. **路径转换** `toWslPath()`:Windows 路径 `D:\vault` → WSL 路径 `/mnt/d/vault`(盘符变小写,塞进 `/mnt/<盘符>/`)。
2. **spawn wsl.exe**:`spawn('wsl.exe', ['-d', DISTRO, '--cd', wslCwd, '-e', CLAUDE, ...args])`,意思是"在指定发行版里、切到目标目录、执行 claude,参数原样传"。
3. **stdio 透传**:`stdio: 'inherit'` 把标准输入输出直接透传,让 WSL 里的交互界面直接显示在 Windows 终端里。

关键点还有一个:**`wsl.exe` 会把 Windows 侧的环境变量自动转发进 WSL**。所以只要在 Claudian / 系统环境里配好 `ANTHROPIC_AUTH_TOKEN`、`ANTHROPIC_BASE_URL` 这些变量,WSL 里的 Claude Code 不用重复配。

### 2.3 脚本全文

> 这是本仓库 `scripts/cli-wrapper.cjs` 的脱敏版。把 `<you>` / `<user>` 替换成你的实际路径即可。

```javascript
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
```

只有 40 行,没有任何第三方依赖,`node` 是 Windows 侧本来就有的运行时。

---

## 3. 配置步骤

### 3.1 放文件

把脚本放到 Windows 侧任意目录,比如 `C:\Users\<you>\claude-wsl\cli-wrapper.cjs`。脚本会通过 `wsl.exe -e /home/<user>/.local/bin/claude` 去 WSL2 里找 `claude`,请确认你的 WSL2 里 `which claude` 的路径;不同安装方式路径不同,用环境变量覆盖即可。

### 3.2 在 Claudian 里配置

Claudian(Windows 桌面端)这类客户端会有一个 **"Claude CLI path"** 设置,把它指到上面的 wrapper 文件:

```
C:\Users\<you>\claude-wsl\cli-wrapper.cjs
```

然后在它的 **Environment** 里设置(作用等于 Windows 环境变量,会被转发进 WSL):

```
CLAUDE_WSL_DISTRO=Ubuntu
CLAUDE_WSL_CLAUDE=/home/<user>/.local/bin/claude
ANTHROPIC_AUTH_TOKEN=<你的 token>
ANTHROPIC_BASE_URL=<你的 API 地址>
```

> `ANTHROPIC_*` 也可以直接放在 Windows 用户环境变量里,效果一样。

### 3.3 验证

在 Windows 的终端(或 Claudian 里)手动跑一次:

```powershell
cd D:\vault
node C:\Users\<you>\claude-wsl\cli-wrapper.cjs --version
```

能打印出 Claude Code 的版本号,说明链路通了。加上 `CLAUDE_WSL_DEBUG=1` 能看到它实际执行的 WSL 路径:

```powershell
set CLAUDE_WSL_DEBUG=1
node C:\Users\<you>\claude-wsl\cli-wrapper.cjs --version
```

输出里会出现类似 `[claude-wsl] cwd=/mnt/d/vault` 的一行——确认它定位到了正确的库目录。

---

## 4. 知识库工作流

### 4.1 库结构建议

一个简单的知识库骨架(`D:\vault`):

```
vault/
├── .obsidian/        # Obsidian 配置(插件、主题)
├── 01-收集/          # 摘录、剪藏、待整理的原文
├── 02-学习/          # 已整理的笔记、概念卡
├── 03-输出/          # 文章、周报、成品内容
└── 99-模板/          # 各类笔记模板
```

> 这套 `数字-分类` 命名不是必须的,但它能让 Claude Code 一眼看懂库的组织方式,减少误放。

### 4.2 常用玩法

因为 Claude Code 在 `/mnt/d/vault` 目录下运行,它就能直接读写库里的所有 markdown。配合 `-p`(打印模式)可以一条命令完成小任务:

```bash
# 在 WSL2 里,cd 到库目录后:
claude -p "给 01-收集/ 里所有没有标签的笔记,根据内容补上合适的 frontmatter 标签"

claude -p "把 01-收集/ 里和『分布式系统』相关的笔记,重命名为概念卡格式,移动到 02-学习/"

claude -p "根据 02-学习/ 里最近的 5 条笔记,生成一篇 03-输出/ 的周报初稿,包含双链 [[...]]"
```

交互式则直接 `claude`,在 `/mnt/d/vault` 下和它多轮对话,让它边读边改。每次 Claude Code 的改动,Obsidian 都会自动刷新出来。

### 4.3 双链与模板

- **双链**:在提示词里显式要求"引用相关笔记用 `[[笔记名]]` 双链",Claude Code 会按库里的实际文件名生成,Obsidian 的图谱视图自然连起来。
- **模板**:把常用格式做成 `99-模板/` 下的文件,提示词里写"按 `99-模板/读书笔记.md` 的格式生成",产出风格统一。
- **一致性**:把库的结构约定写进一个 `CLAUDE.md` 放在库根目录,Claude Code 会自动读取,长期保持行为一致。

### 4.4 通过 Windows 侧程序调用

不只是 Claudian,任何能指定"Claude CLI path"或能执行 node 脚本的 Windows 程序,都能指向这个 wrapper。比如 Obsidian 的社区插件里配置一条 shell 命令:

```powershell
node C:\Users\<you>\claude-wsl\cli-wrapper.cjs -p "整理当前笔记,补充缺失的标签"
```

**注意**:插件或脚本的当前工作目录决定了 wrapper 会定位到哪个库,所以在调用前先 `cd` 到库目录。

---

## 5. 排错清单

| 现象 | 排查 |
|---|---|
| 报错 `failed to spawn wsl.exe` | Windows 上没有 `wsl.exe`(老系统)或不在 PATH;确认在 cmd 里能 `where wsl` |
| 打开后路径不对 | 开 `CLAUDE_WSL_DEBUG=1`,看 `cwd=` 是不是你要的库;不是就检查调用方的当前目录 |
| WSL 里找不到 `claude` | 用 `CLAUDE_WSL_CLAUDE` 显式指定 `which claude` 的完整路径 |
| 代理/网络问题 | 先看本仓库的《01 · WSL2 自动配置代理与智能切换》,把代理同步好再跑 |
| Windows 环境变量没带进 WSL | 确认变量是在"系统/用户环境变量"或 Claudian 的 Environment 里,而非某个 shell 局部变量 |

---

## 6. 小结

这套方案的骨架其实一句话:**Obsidian 管"看",Claude Code 管"改",`cli-wrapper.cjs` 管"桥"**。三个角色各干各的,不互相绑架——库还是你的普通 markdown 文件夹,不用 Obsidian 的私有格式;Claude Code 也只是个 CLI,随时能换。

如果配合上一篇文章的代理同步方案,整个链路就是:Windows 开代理 → WSL2 自动同步 → Claude Code 联网工作 → 直接写 Obsidian 库。两个"工具卡"拼起来,就是一套完整的 WSL2 AI 工作环境。

---

*本仓库完整代码与更多说明见 [README](../README.md)。*
