import { execFile } from 'node:child_process';
import { startChatServer } from './chat-server.mjs';

try {
  // Never open an unrelated service that already owns the default port.
  const { origin } = await startChatServer().catch(error => {
    if (error.code !== 'EADDRINUSE') throw error;
    console.log('默认端口已占用，本次预览改用空闲端口。');
    return startChatServer(0);
  });
  const url = origin + '/?desktop=1';
  console.log('小音桌面布局预览  ' + url);
  console.log('保留此窗口，修改前端后刷新。按 Ctrl+C 停止服务。');
  console.log('预览沿用项目数据，请避免在桌面版和预览页同时编辑。');
  if (process.platform === 'win32' && !process.argv.includes('--no-open')) {
    execFile('explorer.exe', [url], { windowsHide: true }, error => {
      if (error?.code === 'ENOENT') console.warn('请在浏览器打开上面的网址。');
    });
  }
} catch (error) {
  console.error('小音预览启动失败', error.message);
  process.exitCode = 1;
}
