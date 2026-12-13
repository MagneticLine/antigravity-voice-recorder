# Antigravity Voice Recorder (`voice-recorder`)

一个零依赖（Node.js 22+ 原生 ESM）的 **Google Antigravity** 桌面端插件：在聊天输入框发送按钮左侧注入“录制并发送音频”按钮，直接录制 **16 kHz 单声道 16-bit PCM `.wav`** 并作为原生音频附件发给主力 Gemini 模型（不经过 ASR 转文字，不切换至 Gemini Live）。

## 核心特性

- **双模式手势**：
  - **长按说话（≥ 250ms）**：按住录音，松手自动停止并进入确认卡片；
  - **短按锁定（< 250ms）**：点一下松开持续录音，手动点击“结束录音”进入确认卡片。
- **独立确认卡片**：支持**实时波形试听 / 结束试听**，并提供 **发送 / 附加 / 丢弃** 三项操作，选择后自动关闭。
- **0 Token 生命周期托管**：以空工具列表（`tools/list -> []`）MCP Stdio 入口随 Antigravity 自动拉起与退出，不消耗上下文 Token，不修改 `app.asar`。
- **安全边界**：不偷偷修改系统注册表或快捷方式，不静默录音；仅在用户主动点击/长按按钮时开启麦克风，音频仅保存在内存中。

---

## 前置要求

1. **Node.js 22+**（需确保 `node` 在系统 `PATH` 中）。
2. **Antigravity 已开启本地 CDP 调试端口（`--remote-debugging-port=0`）**：
   - 如果你本机已安装并启用了 `antigravity-usage-monitor`，通常无需额外配置；
   - 如果是全新的 Antigravity，请在启动快捷方式的目标末尾手动加上 `--remote-debugging-port=0` 并重启 Antigravity，或在 Windows 上显式运行本仓库提供的可选脚本：
     ```powershell
     # 先预览将修改的快捷方式
     pwsh -File .\scripts\enable-cdp.ps1 -WhatIf
     # 确认后执行
     pwsh -File .\scripts\enable-cdp.ps1
     ```

---

## 安装方式（免 `npm install`）

### 方式一：Git Clone 直装（推荐）

```bash
git clone --depth 1 https://github.com/MagneticLine/antigravity-voice-recorder.git ~/.gemini/config/plugins/voice-recorder
```

Windows PowerShell：
```powershell
git clone --depth 1 https://github.com/MagneticLine/antigravity-voice-recorder.git "$env:USERPROFILE\.gemini\config\plugins\voice-recorder"
```

### 方式二：Release ZIP 解压安装

从 GitHub Releases 下载 `voice-recorder.zip`，解压到 `~/.gemini/config/plugins/`（确保存在 `~/.gemini/config/plugins/voice-recorder/plugin.json`）：

```powershell
$pluginsDir = "$env:USERPROFILE\.gemini\config\plugins"
New-Item -ItemType Directory -Path $pluginsDir -Force | Out-Null
Invoke-WebRequest -Uri "https://github.com/MagneticLine/antigravity-voice-recorder/releases/latest/download/voice-recorder.zip" -OutFile "$env:TEMP\voice-recorder.zip"
Expand-Archive -Path "$env:TEMP\voice-recorder.zip" -DestinationPath $pluginsDir -Force
```

### 启用插件

打开 Antigravity → 左侧 **自定义（Customizations）→ Plugins** → 开启 **Voice Recorder**（无需手动重启；开启后自动拉起后台进程并在输入框发送按钮左侧挂载按钮）。

---

## 本地开发与打包

```powershell
# 运行单元测试
npm test

# 直接覆盖同步到本机插件目录
npm run install-plugin

# 生成 GitHub Release ZIP（输出至 dist/voice-recorder.zip）
npm run package-release
```

## 卸载方式

1. 在 Antigravity 的 **Customizations → Plugins** 中关闭 **Voice Recorder**（后台进程会自动清理界面并退出）；
2. 删除 `~/.gemini/config/plugins/voice-recorder` 目录即可。
