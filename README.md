# wsl2-ai-toolkit

> WSL2 × Claude Code × Obsidian —— 一套把 WSL2 里的 AI 工具链打通到 Windows 桌面环境的实用工具箱。

## 这是什么

在 WSL2 里用 Claude Code 会遇到两件麻烦事:网络(代理)要单独配、Obsidian 库又住在 Windows 侧。这个仓库把两套能直接跑起来的方案整理成了文章和脚本,拿过去就能用。

## 目录结构

```
wsl2-ai-toolkit/
├── README.md                          # 本文件
├── articles/
│   ├── 01-wsl2-proxy-auto-switch.md   # WSL2 自动配置代理与智能切换
│   └── 02-claude-code-obsidian.md     # WSL2 里 Claude Code 构建 Obsidian 知识库
└── scripts/
    └── cli-wrapper.cjs                # Windows → WSL2 拉起 Claude Code 的桥接脚本(脱敏版)
```

## 文章

| # | 标题 | 一句话简介 |
|---|---|---|
| 01 | [WSL2 ▎ 自动配置代理与智能切换](articles/01-wsl2-proxy-auto-switch.md) | 读 Windows 注册表自动同步代理开关,`git`/`curl`/`claude` 免配置走代理 |
| 02 | [WSL2 ▎ 用 Claude Code 构建 Obsidian 知识库](articles/02-claude-code-obsidian.md) | 40 行桥接脚本,让 Windows 侧 Obsidian/Claudian 调用 WSL2 里的 Claude Code |

## 快速开始

1. 克隆本仓库:

   ```bash
   git clone https://github.com/<your-name>/wsl2-ai-toolkit.git
   ```

2. 复制桥接脚本,替换占位符:

   ```bash
   mkdir -p ~/claude-wsl
   cp wsl2-ai-toolkit/scripts/cli-wrapper.cjs ~/claude-wsl/
   # 把 cli-wrapper.cjs 里的 <you> / <user> 替换成你的实际路径
   ```

3. 在 Claudian(或任意 Windows 侧客户端)里,把 **"Claude CLI path"** 指到该脚本,并在 Environment 里配置 `ANTHROPIC_*` 环境变量。

4. 在 Windows 终端验证:

   ```powershell
   cd D:\vault
   node %USERPROFILE%\claude-wsl\cli-wrapper.cjs --version
   ```

5. 代理问题先看[文章 01](articles/01-wsl2-proxy-auto-switch.md),直接把 `proxy-sync` 函数加进 `~/.bashrc` 即可。

## 隐私说明

- 仓库内所有内容均已**脱敏**:用户名、路径、端口、token 全部替换为 `<you>` / `<user>` / `<port>` 等占位符。
- 请勿把真实 API token、`ANTHROPIC_AUTH_TOKEN`、真实路径提交进任何公开仓库。
- 推送前建议自检:在仓库内搜索密钥 / 个人路径特征(例如 `sk-` 开头的长字符串、你的用户名、真实目录名),确认无命中。

## 环境要求

- Windows 11 22H2+(或安装了新版 WSL 的 Win10)
- WSL2 + 一个发行版(默认 `Ubuntu`)
- WSL2 里安装好 Claude Code(`curl -fsSL https://claude.ai/install.sh | bash`)
- Windows 侧有 Node.js(运行桥接脚本)

## License

MIT
