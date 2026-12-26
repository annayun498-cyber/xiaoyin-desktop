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
page = replaceRequired(page, 'width=device-width,initial-scale=1', 'width=device-width,initial-scale=1,viewport-fit=cover');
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
  + '<button id="mobileAudioNav" type="button">声音</button><button id="mobileSettingsNav" type="button">设置</button>\n'
  + '</nav>\n<div class="toast" id="toast"');
page = page.replace(/^\s*<button class="companion-trigger" id="openAiChat(?:Settings)?"[^\n]*\n/gm, '');
page = page.replace(/<dialog class="ai-chat" id="aiChat"[\s\S]*?<\/dialog>\s*/g, '');
page = page.replace(/<dialog class="ai-chat ai-api-dialog"[\s\S]*?<\/dialog>\s*/g, '');
page = page.replace(/<script src="chat\.js" defer><\/script>\s*/, '');
page = replaceRequired(page, '<script src="storage.js"></script>', '<script src="mobile-bridge.js"></script>');

// Chat is unavailable in the offline mobile build. Timer hooks use the bridge at runtime.
page = page.replace(/^\s*<button [^\n]*id="askNextStep"[^\n]*\n/m, '');

await mkdir(output, { recursive:true });
await writeFile(new URL('index.html', output), page);
for (const name of ['styles.css', 'ambience.js', 'desk-pet.js', 'timer.js', 'app.js']) {
  await cp(new URL(name, source), new URL(name, output));
}
await cp(new URL('assets/', source), new URL('assets/', output), { recursive:true });
await cp(new URL('mobile.css', import.meta.url), new URL('mobile.css', output));
await build({ entryPoints:['mobile-bridge.js'], bundle:true, format:'iife', outfile:'www/mobile-bridge.js', target:'chrome111' });
