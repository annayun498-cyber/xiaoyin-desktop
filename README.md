# 小音 · 共桌时光

小音是一款桌面专注应用。开始一段专注时，小音会在桌边读书。结束时，可以记下进度和下一步，也可以让她结合桌边笔记拆解任务。

## 本地运行

安装 Node.js 24 后，在项目根目录执行以下命令。网页预览和服务端测试都使用 Node 内置模块，无需安装依赖。

```sh
node --test
node chat-server.mjs
```

打开 [桌面布局预览](http://127.0.0.1:8766/?desktop=1)。动态立绘需要 WebGL 2。番茄钟、桌边笔记和环境音可以离线使用。使用聊天前，在「AI 接口设置」填写服务地址和模型。发送消息会将近期对话、当前任务、笔记摘要与计时状态发给所选模型服务。

浏览器预览与桌面版默认共用项目存档。开发时可以在启动服务前设置环境变量 `XIAOYIN_DATA_DIR` 指向独立目录。

## 从哪里读代码

| 关注点 | 入口 | 设计 |
| --- | --- | --- |
| 页面与装配 | [index.html](index.html) · [styles.css](styles.css) · [app.js](app.js) | 页面声明资源顺序，入口等存档加载完成后连接计时、语音、桌宠和立绘。 |
| 专注与笔记 | [timer.js](timer.js) | 用截止时间恢复倒计时。对外提供当前阶段和存档快照，按完成日期累计专注时长。 |
| 音频与桌宠 | [ambience.js](ambience.js) · [desk-pet.js](desk-pet.js) | Web Audio 合成环境音，语音播放时降低音乐音量。桌宠根据计时阶段切换姿势，区分点击和拖动。 |
| 立绘与日常 | [calm.js](assets/daily/calm.js) · [daily-fsm.js](assets/daily/daily-fsm.js) · [daily-art.js](assets/daily/daily-art.js) | 在自动日程与手动动作间切换。聊天时暂停动作进度，画面中的道具跟随角色。 |
| 表情与眨眼 | [运动](assets/daily/portrait-motion.js) · [脸部](assets/daily/face-paint.js) · [眼睑](assets/daily/eyelid-rig.js) · [网格](assets/daily/portrait-mesh.js) | 运动曲线驱动网格，片元着色器合成眼睑。额外的眼睑绘制通道初始化失败时，改用 Canvas 2D 合成眼睑。 |
| 流式聊天 | [chat.js](chat.js) · [chat-server.mjs](chat-server.mjs) | 本机服务把三种协议统一为 SSE 增量消息。前端在收到完整回复后派发一次 `xiaoyin:reply` 事件。 |
| 本地存档 | [storage.js](storage.js) · [project-data.mjs](project-data.mjs) | 服务端在同一进程内串行合并各键的变更，写完临时文件再替换正式存档。 |

## 安卓版 1.1

手机与桌面共用计时、笔记、立绘、音频和 [聊天协议](chat-protocol.mjs)。安卓端用 [Capacitor 原生插件](mobile/android/app/src/main/java/com/xiaoyin/cozyfocus/XiaoyinChat.java) 直连所选 HTTPS 接口，无需在电脑上运行聊天服务。

- 打开底栏「聊天」→「接口设置」，选择 DeepSeek、OpenAI 兼容接口、Anthropic 或 Gemini，填写模型和自己的密钥。「测试连接」只发送测试问候和小音的基础设定。模型服务可能收费。
- 发送聊天消息或点击「让小音帮拆下一步」时，会向该接口发送近期对话、任务、桌边笔记摘要和计时状态。手机和电脑各自存档。聊天记录保存在本机，可用「新对话」清空。
- 默认只在当前页面使用输入的密钥。点击「记住密钥」后，应用使用 Android Keystore 中的密钥加密保存，按 API 格式和地址区分。可在同一地址下清除。
- 动态小音需要支持 WebGL 2 的 Android System WebView。计时、笔记、内置音乐和日常动作可以离线使用。

在安装了 Node.js 24、JDK 21 与 Android SDK 36 的环境中设置好 `JAVA_HOME` 和 `ANDROID_HOME`，从仓库根目录运行以下 PowerShell 命令。

```powershell
Set-Location mobile
npm ci
npm run sync:android
Set-Location android
.\gradlew.bat :app:assembleDebug
```

体验包生成在 `mobile/android/app/build/outputs/apk/debug/app-debug.apk`。覆盖安装需要包名和签名与旧版一致。仓库不包含签名文件、个人密钥、存档或 APK。修改共享页面、脚本或素材后，请重新执行同步和构建。

## 测试与发布

- [test/server.test.mjs](test/server.test.mjs) 覆盖外部来源拦截、请求体字节上限、三种模型协议和并发存档。可单独执行 `node --test test/server.test.mjs`。
- [tests/](tests/) 覆盖书桌上下文、超限上传提前响应和流式分包。根目录运行 `node --test` 会执行两组测试，无需真实密钥。
- 桌面版只维护根目录源码。按 [开发工作流](AGENTS.md) 先运行 `.\sync-desktop.ps1 -WhatIf` 核对清单，再执行增量同步。移动端的独立构建流程见 [mobile/package.json](mobile/package.json)。
