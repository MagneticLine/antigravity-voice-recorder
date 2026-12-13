# Antigravity `voice-recorder` Plugin — Architecture & Implementation Plan

## 1. Objective
Build a lightweight, zero-dependency (Node.js 22+ native ESM) Antigravity Desktop plugin (`voice-recorder`) that adds an explicit, user-triggered voice recording button and floating confirmation card to the Antigravity chat composer.

Instead of running ASR dictation or switching to Gemini Live, the plugin records a real **16 kHz mono 16-bit PCM `.wav`** audio clip and attaches it directly to the Antigravity composer as a native audio attachment (which Antigravity natively renders as an inline audio player pill and sends to the main Gemini model as native multimodal audio).

- **Source repository**: `F:\Project\03-Tools-Automation\agy-plugin`
- **Target plugin install directory**: `C:\Users\WZY\.gemini\config\plugins\voice-recorder`
- **Runtime**: Node.js `v22.20.0` (`D:\Environment\nodejs\node.exe`) — use built-in `WebSocket`, `http`, `node:test`, etc. Zero external npm dependencies required.

---

## 2. Explicit Safety & Scope Guardrails
1. **No OS persistence or host binary modification**:
   - Do **NOT** modify Windows shortcuts (`.lnk`), Windows registry (`HKCU:Run`, `HKCU:Classes`), `argv.json`, or Electron `app.asar`.
   - Do **NOT** edit `C:\Users\WZY\.gemini\config\config.json` directly (Antigravity auto-discovers plugins placed in `~/.gemini/config/plugins/<name>/`).
   - Assume the user already starts Antigravity with `--remote-debugging-port=0` (already enabled on this machine). Read `DevToolsActivePort` read-only; if absent or stale, log clearly and wait/retry gracefully.
2. **Explicit user-triggered recording only (never silent/background recording)**:
   - Recording ONLY starts when the user explicitly clicks or presses-and-holds the injected microphone button.
   - A prominent visual recording card with live duration and audio waveform is always shown during recording.
   - Recorded audio stays in memory (`Blob`) and is ONLY attached/sent when the user explicitly clicks **Attach (附加)** or **Send (发送)**. Clicking **Discard (丢弃)** immediately discards the audio buffer and closes the card.
3. **Loopback-only & clean disposal**:
   - Any local helper HTTP server (if needed) must bind strictly to `127.0.0.1` with a per-session random token.
   - When Antigravity closes `stdin` (plugin disabled or app exited) or sends `SIGTERM`/`SIGINT`, cleanly remove all injected Shadow DOM nodes via CDP and exit.

---

## 3. Exact UX & State Machine Specification

### 3.1 Trigger Button
- Mounted near the Antigravity chat composer controls (inside an isolated Shadow DOM host so host CSS never collides).
- Uses host CSS variables (`--color-background-*`, `--color-text-*`, `--color-border-*`, etc. with clean dark-mode fallbacks) to blend naturally with Antigravity's native UI.
- Re-mounted automatically via `MutationObserver` when switching conversations or opening new windows; deduplicated by a unique element ID/attribute so multiple buttons never appear.

### 3.2 Hybrid Gesture State Machine (Single Unified Card UI)
States: `idle` → `recording_pressing` → (`recording_locked` | `review`) → `submitting` → `idle`

1. **`idle` → `pointerdown` on mic button**:
   - Immediately request/start microphone capture and open the floating recording card right above the composer.
   - Enter `recording_pressing` and start a hold-threshold timer (`HOLD_THRESHOLD_MS = 250`).
   - Show live timer (`0:00`), real-time animated waveform bars (driven by `AnalyserNode`), and a **"结束录音" (Stop)** + **"丢弃" (Discard)** control.
2. **Short click (`pointerup` before `250ms`)**:
   - Transition `recording_pressing` → `recording_locked`.
   - Keep recording continuously until the user explicitly clicks **"结束录音" (Stop)** (or clicks **"丢弃"**).
3. **Press-and-hold (`pointerup` after `>= 250ms`)**:
   - Stop recording immediately upon `pointerup`.
   - Transition `recording_pressing` → `review` (card stays open!).
4. **Manual Stop (`recording_locked` → click "结束录音")**:
   - Stop recording and transition to `review` (card stays open!).
5. **`review` state** (card MUST remain open until user clicks one of the 3 actions):
   - Show recorded duration and an inline preview play/pause button (`▶ / ⏸`) for the recorded WAV `Blob`.
   - Show 3 clear action buttons:
     - **发送 (Send)**: Attach the WAV `File` to the composer, wait/verify that the native audio attachment pill appears in the composer (bounded timeout), then click the native Send button (or submit), then close the card and reset to `idle`.
     - **附加 (Attach)**: Attach the WAV `File` to the composer as an unsent native audio attachment pill, then close the card and reset to `idle`.
     - **丢弃 (Discard)**: Release the `Blob` / object URL and close the card to `idle`.
6. **Edge cases**:
   - Guard against 0-byte or near-empty recordings (`< 200ms` or `wavBytes.byteLength <= 44`): show a brief warning in the card instead of attaching an empty `.wav` (Antigravity omits 0-byte `.wav` files).
   - Ensure `MediaStream` tracks are always stopped (`track.stop()`) immediately when recording ends or is discarded so the OS microphone indicator turns off promptly.
   - Handle `pointercancel` / window blur safely during `recording_pressing`.

---

## 4. Technical Architecture

### 4.1 Plugin Layout
```text
F:\Project\03-Tools-Automation\agy-plugin\
├── PLAN.md
├── package.json               # {"type": "module", "scripts": {"test": "node --test", "install-plugin": "node scripts/install-plugin.mjs"}}
├── plugin.json                # Antigravity plugin manifest
├── mcp_config.json            # Zero-tool MCP stdio entrypoint
├── src/
│   ├── mcp-entry.mjs          # Zero-tool MCP stdio host (tools/list -> []) + daemon lifecycle manager
│   ├── cdp/
│   │   ├── devtools-port.mjs  # Read-only DevToolsActivePort parser + /json/version & /json/list discovery
│   │   ├── client.mjs         # Lightweight CDP WebSocket client using Node 22 global WebSocket
│   │   └── controller.mjs     # Multi-window polling, hot injection, version tracking, clean disposal
│   └── injected/
│       ├── wav-encoder.mjs    # Pure JS Float32 PCM -> 16kHz mono 16-bit RIFF/WAVE encoder (unit-testable)
│       ├── state-machine.mjs  # Pure gesture & card state machine (unit-testable)
│       └── overlay-bundle.mjs # Builds the self-contained IIFE injected into Antigravity renderer (Shadow DOM + MediaRecorder/AudioContext + composer attach/send)
├── scripts/
│   └── install-plugin.mjs     # Copies runtime files cleanly to C:\Users\WZY\.gemini\config\plugins\voice-recorder
└── test/
    ├── wav-encoder.test.mjs
    ├── state-machine.test.mjs
    ├── devtools-port.test.mjs
    └── mcp-entry.test.mjs
```

### 4.2 Zero-Token MCP Stdio Entrypoint (`mcp_config.json`)
```json
{
  "mcpServers": {
    "voice-recorder-host": {
      "command": "node",
      "args": ["${PLUGIN_ROOT}/src/mcp-entry.mjs"]
    }
  }
}
```
- Implements minimal JSON-RPC 2.0 over stdio (`initialize`, `notifications/initialized`, `tools/list` returning `{ tools: [] }`, `ping`).
- Consumes **0 context tokens** in conversations.
- Starts the CDP controller automatically when Antigravity enables the plugin; disposes injected DOM and exits cleanly on `stdin` `end`/`close` or `SIGINT`/`SIGTERM`.

### 4.3 Live DOM Discovery & Composer Attachment
Before finalizing DOM selectors in `overlay-bundle.mjs`:
1. Inspect `%APPDATA%\Antigravity\DevToolsActivePort` (read-only) and query the live Antigravity desktop window via CDP to verify:
   - Exact selector/anchor for the chat composer container & toolbar button bar.
   - Exact mechanism Antigravity's composer uses to accept `.wav` files:
     - Hidden `<input type="file">` (`files = dt.files` + `change` event), OR
     - `ClipboardEvent('paste')` with `DataTransfer` on the Lexical/contenteditable editor, OR
     - `DragEvent('drop')` with `DataTransfer` on the composer dropzone.
   - Exact selector to detect when the native audio player pill has mounted (so **Send** waits for attachment readiness instead of racing).
   - Exact selector for the active Send button.
   - Whether `navigator.mediaDevices.getUserMedia({ audio: true })` succeeds inside the Antigravity renderer window.
2. If any prerequisite (e.g., `DevToolsActivePort` unavailable, `getUserMedia` blocked, or composer rejects synthetic file events) fails, document the exact error and stop/report clearly instead of hacking around it.

---

## 5. Verification Plan
1. **Automated Unit Tests (`node --test`)**:
   - `wav-encoder.test.mjs`: verifies RIFF/WAVE header, sample rate (16000), channel count (1), bits per sample (16), non-empty PCM payload, and duration calculation.
   - `state-machine.test.mjs`: verifies short-click lock (`< 250ms`), press-and-hold stop (`>= 250ms`), manual stop, review actions (`send`, `attach`, `discard`), empty/too-short guard, and `pointercancel`.
   - `devtools-port.test.mjs`: verifies two-line `DevToolsActivePort` parsing, invalid/empty file handling, and candidate path resolution on Windows.
   - `mcp-entry.test.mjs`: spawns `src/mcp-entry.mjs`, verifies `initialize` + `tools/list` returns `[]`, and verifies clean exit on stdin EOF.
2. **Plugin Packaging Check**:
   - Run `scripts/install-plugin.mjs` to install into `C:\Users\WZY\.gemini\config\plugins\voice-recorder` (never touching `config.json`) and verify all deployed files exist and pass `node --check`.
3. **Live Smoke Test (if CDP is active)**:
   - Verify the controller connects to the live Antigravity window, mounts the Shadow DOM mic button without console errors, and cleanly unmounts on disposal.
