# WSL2 ▎ 自动配置代理与智能切换

> 一套在 WSL2 里让 `git` / `curl` / `npm` / `claude` 自动走代理、代理开关一键同步的实用方案。

---

## 1. 问题背景

WSL2 默认跑在一个独立的虚拟网络里(NAT 模式),它和 Windows 主机的网络是**隔离**的。于是经常出现这类烦恼:

- 在 Windows 上开了代理软件(Clash / V2Ray 等),但 WSL2 里的 `git clone`、`npm install`、`curl` 依然直连,要么超时要么被墙。
- 想让它走代理,得手动 `export http_proxy=...`,换网络 / 重启 WSL 又得重来。
- 代理软件开了、关了,两边的状态总是对不上。

本文给两套方案:

- **方案 A(静态配置)**:一次配好,适用大多数场景。
- **方案 B(智能切换)**:每次登录 WSL 自动读取 Windows 侧的代理开关状态,代理开了就跟着开、关了就自动清掉。也就是标题里说的"自动配置与智能切换"。

> 说明:本文以代理软件监听 `127.0.0.1:7890` 为例,请按你的实际端口替换。文中所有 `<you>` / `<port>` 都是占位符,替换成你自己的值。

---

## 2. 方案 A · 静态配置

### A1. 镜像网络模式(Win11 22H2+ 推荐)

新版 WSL(2.0+)+ Win11 22H2 支持 **mirrored(镜像)网络模式**:WSL2 直接共享 Windows 的网卡和 `localhost`,代理软件监听的本机端口在 WSL 里也能直接用。

在 `C:\Users\<you>\.wslconfig` 写入:

```ini
[wsl2]
networkingMode=mirrored
```

然后重启 WSL:

```powershell
wsl --shutdown
```

之后在 WSL2 里,代理地址就是 Windows 本机:

```bash
export http_proxy=http://127.0.0.1:7890
export https_proxy=http://127.0.0.1:7890
```

验证(能访问 Google 说明代理通了):

```bash
curl -sS -m 10 -o /dev/null -w '%{http_code}\n' https://www.google.com
```

**局限**:需要较新的 Windows/WSL 版本;部分旧版 WSL 的镜像模式有 DNS 或端口占用的小毛病。

### A2. 非镜像模式下的传统写法

如果你的版本不支持 mirrored,就只能用 **Windows 主机 IP**(WSL 虚拟机对 Windows 宿主的网关地址):

```bash
HOST_IP=$(ip route show default | awk '{print $3}')
export http_proxy="http://$HOST_IP:7890"
export https_proxy="http://$HOST_IP:7890"
```

> 早期版本也可以用 `/etc/resolv.conf` 里的 nameserver 作为宿主 IP,但网关方式更稳定。

手动 export 很麻烦,通常会把上面几行写进 `~/.bashrc`。但静态写法有个硬伤:**代理软件没开的时候,环境变量照样在,所有命令都会去连一个不存在的端口,反而更慢**。这就是需要"智能切换"的原因。

---

## 3. 方案 B · 智能切换(推荐)

核心思路一句话:**Windows 侧代理软件的开关状态,写在哪里?答案是注册表。** 系统代理一开,Windows 会往注册表写 `ProxyEnable=1` 和 `ProxyServer=地址`;一关,`ProxyEnable=0`。我们在 WSL2 里直接 `reg.exe` 去读,然后照着同步 WSL 里的代理环境变量。

`reg.exe` 是 Windows 自带的注册表工具,WSL2 里可以直接调用,不需要装任何东西。

### 3.1 先手动看一次注册表

```bash
reg.exe query "HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings" /v ProxyEnable
reg.exe query "HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings" /v ProxyServer
```

代理开着的典型输出:

```
    ProxyEnable    REG_DWORD    0x1
    ProxyServer    REG_SZ    127.0.0.1:7890
```

关掉之后 `ProxyEnable` 会变成 `0x0`。这就是我们要的开关信号。

### 3.2 `proxy-sync` 同步函数

把下面这个函数加进 `~/.bashrc`(zsh 则加进 `~/.zshrc`):

```bash
# proxy-sync: 读取 Windows 注册表,自动同步 WSL2 的代理环境变量
proxy-sync() {
  local key="HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings"
  local enable server

  enable=$(reg.exe query "$key" /v ProxyEnable 2>/dev/null \
    | grep -i ProxyEnable | awk '{print $3}' | tr -d '\r')
  server=$(reg.exe query "$key" /v ProxyServer 2>/dev/null \
    | grep -i ProxyServer | awk '{print $3}' | tr -d '\r')

  if [[ "$enable" == "0x1" && -n "$server" ]]; then
    export http_proxy="http://$server"
    export https_proxy="http://$server"
    export all_proxy="http://$server"
    export no_proxy="localhost,127.0.0.1,::1,10.0.0.0/8,192.168.0.0/16,*.local"
    echo "[proxy-sync] 代理已启用: $server"
  else
    unset http_proxy https_proxy all_proxy
    echo "[proxy-sync] Windows 代理未开启,已清除 WSL 代理"
  fi
}

# 每次新开终端自动同步一次
proxy-sync
```

要点:

- `tr -d '\r'`:去掉 `reg.exe` 输出里的 Windows 换行符,不然变量会带个 `\r` 导致代理地址错乱。
- `no_proxy`:放行本地、内网和 `*.local`,避免走代理访问内网服务。
- 末尾自动调用一次,所以**新开终端就会自动按 Windows 当前状态配置好**。
- 某些代理软件会把 `ProxyServer` 写成 `http=127.0.0.1:7890;https=127.0.0.1:7890` 这种多段格式,简单场景直接用即可;遇到这种格式再按需解析。

手动用:

```bash
source ~/.bashrc   # 或重开终端
proxy-sync         # 随时手动同步一次
```

### 3.3 进阶:开机/切换后自动生效

- 已经实现了"新终端自动同步",日常够用。
- 如果你希望"Windows 侧一切换代理,WSL 立刻跟着变",可以配合 Windows 侧代理软件的"系统代理变更"事件,或用一个 5 秒轮询的后台任务:

```bash
# 可选:后台轮询,每 5 秒检测一次开关变化
while true; do
  cur=$(reg.exe query "$key" /v ProxyEnable 2>/dev/null \
    | grep -i ProxyEnable | awk '{print $3}' | tr -d '\r')
  [ "$cur" != "$last" ] && { proxy-sync; last="$cur"; }
  sleep 5
done
```

> 注意:轮询方案会多一个常驻进程,量力而行。多数人用"新终端自动同步"就够了。

### 3.4 验证是否生效

```bash
# 走代理访问(返回 200 说明代理通)
curl -sS -m 10 -o /dev/null -w '走代理: HTTP %{http_code}\n' https://www.google.com

# 临时绕过代理直连(观察对比,直连大概率失败或被墙)
env -u http_proxy -u https_proxy \
  curl -sS -m 10 -o /dev/null -w '直连:   HTTP %{http_code}\n' https://www.google.com
```

`git` 不需要单独配:它自动读 `http_proxy` / `https_proxy`。**不建议**把代理地址写死进 `git config --global http.proxy`,否则代理软件换端口/换网络时 `git` 就废了——这正是我们要用环境变量+智能切换的原因。

---

## 4. 小结

| 场景 | 推荐 |
|---|---|
| Win11 22H2+ / WSL2 新版 | 方案 A1 镜像网络 + 方案 B 智能切换(组合使用) |
| 老版本 Windows / WSL | 方案 B 智能切换(自动用宿主 IP) |
| 只想"一次性手动配" | 方案 A2 手动 export |
| 代理软件经常开关 | 方案 B,`proxy-sync` 一劳永逸 |

方案 B 的本质是"让 WSL2 认 Windows 的状态",这套思路不只适用于代理——DNS、PATH、剪贴板,凡是 Windows 侧能查、WSL 侧要用的状态,都能用同样的"读注册表 → 同步环境变量"套路打通。

---

*如果你在用 WSL2 跑 Claude Code,下一篇文章会讲怎么让 Windows 侧的 Obsidian 顺畅调用 WSL2 里的 Claude Code:👉 [02 · WSL2 里 Claude Code 构建 Obsidian 知识库](./02-claude-code-obsidian.md)*
