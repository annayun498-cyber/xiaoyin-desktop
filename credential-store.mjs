import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { dataDirectory, writePrivateFile } from './project-data.mjs';

const directory = process.platform === 'win32' ? path.join(dataDirectory, 'credentials') : null;
const legacyDirectory = directory && process.env.LOCALAPPDATA
  ? path.join(process.env.LOCALAPPDATA, 'Xiaoyin', 'credentials') : null;

function keyPath(format, url) {
  if (!directory) throw new Error('Windows credential storage is unavailable');
  const endpoint = url.origin + url.pathname.replace(/\/+$/, '');
  const file = createHash('sha256').update(`${format}\n${endpoint}`).digest('hex');
  return path.join(directory, `${file}.key`);
}

function windowsCrypt(value, decrypt = false) {
  const loadDpapi = `[void][Reflection.Assembly]::Load('System.Security, Version=4.0.0.0, Culture=neutral, PublicKeyToken=b03f5f7f11d50a3a')
    $inputText = [Console]::In.ReadToEnd()
    $scope = [Security.Cryptography.DataProtectionScope]::CurrentUser`;
  // Keep the same hexadecimal DPAPI format used by Windows PowerShell's SecureString export.
  const command = decrypt
    ? `$encrypted = [byte[]]::new($inputText.Length / 2)
       for ($i = 0; $i -lt $encrypted.Length; $i++) {
         $encrypted[$i] = [Convert]::ToByte($inputText.Substring($i * 2, 2), 16)
       }
       $plain = [Security.Cryptography.ProtectedData]::Unprotect($encrypted, $null, $scope)
       try { [Console]::Out.Write([Text.Encoding]::Unicode.GetString($plain)) }
       finally { [Array]::Clear($plain, 0, $plain.Length) }`
    : `$plain = [Text.Encoding]::Unicode.GetBytes($inputText)
       try {
         $encrypted = [Security.Cryptography.ProtectedData]::Protect($plain, $null, $scope)
         [Console]::Out.Write([BitConverter]::ToString($encrypted).Replace('-', '').ToLowerInvariant())
       }
       finally { [Array]::Clear($plain, 0, $plain.Length) }`;
  const encoded = Buffer.from(`$ErrorActionPreference = 'Stop'\n${loadDpapi}\n${command}`, 'utf16le').toString('base64');
  return new Promise((resolve, reject) => {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
      windowsHide: true,
      stdio: ['pipe', 'pipe', 'ignore']
    });
    let output = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', chunk => { output += chunk; });
    child.once('error', reject);
    child.stdin.on('error', reject);
    child.once('close', code => {
      if (code === 0 && output) resolve(output);
      else reject(Object.assign(new Error('Windows could not open the encrypted credential'), { code: 'XIAOYIN_DPAPI' }));
    });
    child.stdin.end(value);
  });
}

export async function hasSavedKey(format, url) {
  try {
    return (await stat(keyPath(format, url))).isFile();
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

export async function saveKey(format, url, key) {
  const file = keyPath(format, url);
  const encrypted = await windowsCrypt(key);
  await writePrivateFile(file, encrypted);
}

export async function loadKey(format, url) {
  if (!directory) return '';
  const file = keyPath(format, url);
  const encrypted = await readFile(file, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return null;
    throw error;
  });
  return encrypted === null ? '' : windowsCrypt(encrypted, true);
}

export async function forgetKey(format, url) {
  const file = keyPath(format, url);
  if (legacyDirectory) await rm(path.join(legacyDirectory, path.basename(file)), { force: true });
  await rm(file, { force: true });
}

export async function migrateSavedKeys() {
  if (!legacyDirectory) return;
  const files = await readdir(legacyDirectory, { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  for (const file of files) {
    if (!file.isFile() || !/^[0-9a-f]{64}\.key$/.test(file.name)) continue;
    const destination = path.join(directory, file.name);
    if (await stat(destination).catch(() => null)) continue;
    const encrypted = await readFile(path.join(legacyDirectory, file.name), 'utf8');
    await writePrivateFile(destination, encrypted);
  }
}
