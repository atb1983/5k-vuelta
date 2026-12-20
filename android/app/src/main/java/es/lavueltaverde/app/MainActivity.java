package es.lavueltaverde.app;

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
        super.onCreate(savedInstanceState);
    }

    @Override
    protected void load() {
        super.load();
        Bridge bridge = getBridge();
        if (bridge == null || bridge.getWebView() == null) return;
        LocalShellWebViewClient client = new LocalShellWebViewClient(bridge, getAssets());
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
