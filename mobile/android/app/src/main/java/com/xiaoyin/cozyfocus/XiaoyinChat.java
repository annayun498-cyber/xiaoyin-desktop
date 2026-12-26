package com.xiaoyin.cozyfocus;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.net.ssl.HttpsURLConnection;

@CapacitorPlugin(name = "XiaoyinChat")
public class XiaoyinChat extends Plugin {
    private static final String ALIAS = "xiaoyin.chat.v1";
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private volatile HttpsURLConnection connection;

    private SharedPreferences secrets() {
        return getContext().getSharedPreferences(ALIAS, Context.MODE_PRIVATE);
    }

    private String scope(PluginCall call) throws Exception {
        String format = call.getString("format", "");
        String base = call.getString("baseUrl", "");
        URL url = new URL(base);
        if (!format.matches("openai|anthropic|gemini") || !"https".equals(url.getProtocol())
                || url.getHost().isEmpty() || url.getUserInfo() != null
                || url.getQuery() != null || url.getRef() != null) throw new IllegalArgumentException();
        return format + "|" + base;
    }

    private SecretKey deviceKey() throws Exception {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(ALIAS)) return (SecretKey) store.getKey(ALIAS, null);
        KeyGenerator generator = KeyGenerator.getInstance("AES", "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());
        return generator.generateKey();
    }

    private String encrypt(String id, String value) throws Exception {
        if (!value.matches("[ -~]{1,4000}")) throw new IllegalArgumentException();
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, deviceKey());
        cipher.updateAAD(id.getBytes(StandardCharsets.UTF_8));
        return Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP) + ":"
                + Base64.encodeToString(cipher.doFinal(value.getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP);
    }

    private String readKey(String id) throws Exception {
        String data = secrets().getString(id, null);
        if (data == null) return "";
        String[] parts = data.split(":");
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, deviceKey(),
                new GCMParameterSpec(128, Base64.decode(parts[0], Base64.NO_WRAP)));
        cipher.updateAAD(id.getBytes(StandardCharsets.UTF_8));
        return new String(cipher.doFinal(Base64.decode(parts[1], Base64.NO_WRAP)), StandardCharsets.UTF_8);
    }

    @PluginMethod
    public void credential(PluginCall call) {
        worker.execute(() -> {
            try {
                String id = scope(call);
                SharedPreferences prefs = secrets();
                switch (call.getString("action", "")) {
                    case "save":
                        String value = encrypt(id, call.getString("apiKey", ""));
                        if (!prefs.edit().putString(id, value).commit()) throw new IOException();
                        break;
                    case "forget":
                        if (!prefs.edit().remove(id).commit()) throw new IOException();
                        break;
                    case "status": break;
                    default: throw new IllegalArgumentException();
                }
                call.resolve(new JSObject().put("saved", prefs.contains(id)));
            } catch (Exception e) {
                call.reject("无法访问手机密钥存储，请检查接口地址或重新填写密钥。");
            }
        });
    }

    private void post(PluginCall call) throws Exception {
        String id = scope(call);
        String base = call.getString("baseUrl", "");
        String address = call.getString("url", "");
        URL url = new URL(address);
        if (!(address.equals(base) || address.startsWith(base + "/"))
                || !new URL(base).getAuthority().equals(url.getAuthority())
                || !"https".equals(url.getProtocol())) throw new IllegalArgumentException();
        String key = call.getString("apiKey", "");
        if (key.isEmpty()) key = readKey(id);
        if (!key.matches("[ -~]{0,4000}")) throw new IllegalArgumentException();
        HttpsURLConnection http = (HttpsURLConnection) url.openConnection();
        connection = http;
        http.setInstanceFollowRedirects(false);
        http.setConnectTimeout(15000);
        http.setReadTimeout(60000);
        http.setRequestMethod("POST");
        http.setDoOutput(true);
        http.setRequestProperty("Content-Type", "application/json");
        http.setRequestProperty("Accept", call.getBoolean("streaming", false) ? "text/event-stream" : "application/json");
        switch (call.getString("format", "")) {
            case "anthropic":
                http.setRequestProperty("anthropic-version", "2023-06-01");
                if (!key.isEmpty()) http.setRequestProperty("x-api-key", key);
                break;
            case "gemini":
                if (!key.isEmpty()) http.setRequestProperty("x-goog-api-key", key);
                break;
            default:
                if (!key.isEmpty()) http.setRequestProperty("Authorization", "Bearer " + key);
        }
        byte[] json = call.getString("body", "").getBytes(StandardCharsets.UTF_8);
        if (json.length > 524288) throw new IllegalArgumentException();
        http.setFixedLengthStreamingMode(json.length);
        try (OutputStream out = http.getOutputStream()) { out.write(json); }
        int status = http.getResponseCode();
        if (status < 200 || status >= 300) {
            call.setKeepAlive(false);
            call.reject("AI 接口返回 HTTP " + status + (status == 401 || status == 403
                    ? "，请检查密钥和权限。" : "，请检查地址、模型名或额度。"));
            return;
        }
        String type = http.getContentType();
        call.resolve(new JSObject().put("type", type == null ? "application/json" : type));
        try (InputStream in = http.getInputStream()) {
            byte[] buf = new byte[8192];
            int total = 0, count;
            while ((count = in.read(buf)) != -1) {
                total += count;
                if (total > 2097152 || Thread.currentThread().isInterrupted()) throw new IOException();
                call.resolve(new JSObject().put("bytes", Base64.encodeToString(buf, 0, count, Base64.NO_WRAP)));
            }
        }
        call.setKeepAlive(false);
        call.resolve(new JSObject().put("done", true));
    }

    @PluginMethod(returnType = PluginMethod.RETURN_CALLBACK)
    public void send(PluginCall call) {
        call.setKeepAlive(true);
        worker.execute(() -> {
            try {
                post(call);
            } catch (Exception e) {
                call.setKeepAlive(false);
                call.reject(e instanceof SocketTimeoutException ? "连接超时，请稍后重试。"
                        : "请求未完成，请检查手机网络、HTTPS 地址和已保存的密钥。");
            } finally {
                HttpsURLConnection current = connection;
                connection = null;
                if (current != null) current.disconnect();
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        worker.shutdownNow();
        HttpsURLConnection current = connection;
        if (current != null) current.disconnect();
        super.handleOnDestroy();
    }
}
