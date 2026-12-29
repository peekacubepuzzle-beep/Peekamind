package com.peekaverse.peekamind;

import android.os.Bundle;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(DebugPurchasePlugin.class);
        super.onCreate(savedInstanceState);

        // Make WebView text honor Android's system accessibility font scale.
        if (getBridge() != null) {
            WebView webView = getBridge().getWebView();
            if (webView != null) {
                int textZoom = Math.round(getResources().getConfiguration().fontScale * 100f);
                webView.getSettings().setTextZoom(textZoom);
            }
        }
    }
}
