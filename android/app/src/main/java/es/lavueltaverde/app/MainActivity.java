package es.lavueltaverde.app;

import android.content.pm.PackageInfo;
import android.os.Build;
import android.os.Bundle;
import android.webkit.ServiceWorkerClient;
import android.webkit.ServiceWorkerController;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(ScreenBrightnessPlugin.class);
        registerPlugin(GoogleSignInPlugin.class);
        registerPlugin(SaveImagePlugin.class);
        super.onCreate(savedInstanceState);
    }

    @Override
    protected void load() {
        super.load();
        Bridge bridge = getBridge();
        if (bridge == null || bridge.getWebView() == null) return;
        String versionName = "1.0";
        int versionCode = 0;
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            if (info.versionName != null) versionName = info.versionName;
            if (Build.VERSION.SDK_INT >= 28) versionCode = (int) info.getLongVersionCode();
            else versionCode = info.versionCode;
        } catch (Exception ignored) { }
        LocalShellWebViewClient client = new LocalShellWebViewClient(
            bridge, getAssets(), versionName, versionCode
        );
        bridge.setWebViewClient(client);
        if (Build.VERSION.SDK_INT >= 24) {
            try {
                ServiceWorkerController.getInstance().setServiceWorkerClient(new ServiceWorkerClient() {
                    @Override
                    public WebResourceResponse shouldInterceptRequest(WebResourceRequest request) {
                        return client.intercept(request);
                    }
                });
            } catch (Exception ignored) { }
        }
        final String url = bridge.getServerUrl();
        if (url != null && !url.isEmpty()) {
            bridge.getWebView().post(() -> bridge.getWebView().loadUrl(url));
        }
    }
}
