package com.xiaoyin.cozyfocus;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle state) {
        registerPlugin(XiaoyinChat.class);
        super.onCreate(state);
    }
}
