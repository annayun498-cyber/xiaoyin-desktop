import { build } from 'esbuild';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';

function replaceRequired(page, before, after) {
  if (!page.includes(before)) throw new Error('Shared page has changed around: ' + before.slice(0, 80));
  return page.replace(before, after);
}

const source = new URL('../', import.meta.url);
const output = new URL('./www/', import.meta.url);
let page = await readFile(new URL('index.html', source), 'utf8');
page = page.replace(/\r\n/g, '\n');
page = replaceRequired(page, 'width=device-width,initial-scale=1', 'width=device-width,initial-scale=1,viewport-fit=cover,interactive-widget=resizes-content');
page = replaceRequired(page, '</head>', '<link rel="stylesheet" href="mobile.css">\n</head>');
page = replaceRequired(page, '<main>', '<main id="mobileFocusPane">');
page = replaceRequired(page, '<details class="companion-settings">', '<details class="companion-settings" id="mobileSettingsPane">');
page = replaceRequired(page, '<div class="audio-panel">', '<details class="mobile-audio" id="mobileAudioPane"><summary>声音与氛围</summary><div class="audio-panel">');
page = replaceRequired(page, '</footer>', '</details>\n  </footer>');
page = replaceRequired(page, '<label>显示桌宠 <input id="showDeskPet" type="checkbox" checked></label>',
  '<label>显示桌宠 <input id="showDeskPet" type="checkbox" checked></label>\n'
  + '<button class="secondary mobile-notification" id="mobileEnableNotifications" type="button">开启手机通知</button>\n'
  + '<p class="mobile-notification-status" id="mobileNotificationStatus" role="status"></p>');
page = replaceRequired(page, '<div class="toast" id="toast"',
  '<nav class="mobile-nav" aria-label="小音功能">\n'
  + '<button id="mobileFocusNav" type="button">专注</button><button id="mobileNotesNav" type="button">笔记</button>'
  + '<button id="mobileChatNav" type="button">聊天</button><button id="mobileAudioNav" type="button">声音</button><button id="mobileSettingsNav" type="button">设置</button>\n'
  + '</nav>\n<div class="toast" id="toast"');
page = replaceRequired(page, '<script src="storage.js"></script>', '<script src="mobile-bridge.js"></script>');

page = replaceRequired(page, '小音的装扮', '装扮');
page = replaceRequired(page, '记住后，密钥会加密保存在当前 Windows 账户下。', '密钥可加密保存在手机上。');
page = replaceRequired(page, '无需密钥的本机接口可以留空', '填写所选平台的 API 密钥');
page = replaceRequired(page, '<button class="secondary" id="closeAiChat"', '<button class="secondary" id="mobileApi" type="button">接口设置</button><button class="secondary" id="closeAiChat"');
page = replaceRequired(page, 'Enter 发送，Shift + Enter 换行', '和小音说点什么…');

await mkdir(output, { recursive:true });
await writeFile(new URL('index.html', output), page);
for (const name of ['styles.css', 'ambience.js', 'desk-pet.js', 'timer.js', 'app.js', 'chat.js']) {
  await cp(new URL(name, source), new URL(name, output));
}
await cp(new URL('assets/', source), new URL('assets/', output), { recursive:true });
await cp(new URL('mobile.css', import.meta.url), new URL('mobile.css', output));
await build({ entryPoints:['mobile-bridge.js'], bundle:true, format:'iife', outfile:'www/mobile-bridge.js', target:'chrome111' });
