package es.lavueltaverde.app;

import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import com.getcapacitor.Bridge;
import com.getcapacitor.BridgeWebViewClient;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONObject;

/**
 * Serves the bundled web shell (HTML, CSS, JS, images) from the APK for requests to the
 * remote server origin, while /api and other hosts still go to the network.
 * This keeps the UI rendered and styled even when the remote server is slow or down,
 * and keeps cookies/CSRF working because the page origin stays the remote URL.
 *
 * The real APK version is injected into every bundled HTML page so the web layer can
 * report it to the API version gate and show it in Mi perfil.
 */
public class LocalShellWebViewClient extends BridgeWebViewClient {

    private static final Pattern DATE_PATH = Pattern.compile("^results/\\d{4}-\\d{2}-\\d{2}$");
    private static final Pattern RESET_PATH = Pattern.compile("^reset-password/[^/]+$");
    private static final Pattern EVENT_PATH = Pattern.compile("^events/[^/]+$");
    private static final Pattern RUNNER_PATH = Pattern.compile("^parkrunner/[^/]+$");
    private static final Pattern HEAD_TAG = Pattern.compile("<head[^>]*>", Pattern.CASE_INSENSITIVE);

    private final AssetManager assets;
    private final String scheme;
    private final String host;
    private final String basePath;
    private final String baseNoSlash;
    private final String appInfoJson;

    public LocalShellWebViewClient(Bridge bridge, AssetManager assets, String versionName, int versionCode) {
        super(bridge);
        this.assets = assets;
        this.appInfoJson = appInfoJson(versionName, versionCode);
        Uri base = Uri.parse(String.valueOf(bridge.getServerUrl() == null ? "" : bridge.getServerUrl()));
        String s = base.getScheme();
        this.scheme = s == null ? "https" : s;
        String h = base.getHost();
        this.host = h == null ? "la-vuelta-verde.onrender.com" : h;
        String p = base.getPath();
        if (p == null || p.isEmpty()) p = "/";
        if (!p.startsWith("/")) p = "/" + p;
        if (p.equals("/")) {
            this.baseNoSlash = "";
            this.basePath = "/";
        } else {
            if (p.endsWith("/")) p = p.substring(0, p.length() - 1);
            this.baseNoSlash = p;
            this.basePath = p + "/";
        }
    }

    public static String appInfoJson(String versionName, int versionCode) {
        return "{\"platform\":\"android\",\"native\":true,\"version\":"
            + JSONObject.quote(String.valueOf(versionName == null ? "" : versionName))
            + ",\"build\":" + versionCode + "}";
    }

    private static final Map<String, String> MIME = new HashMap<>();
    static {
        MIME.put("html", "text/html");
        MIME.put("css", "text/css");
        MIME.put("js", "application/javascript");
        MIME.put("mjs", "application/javascript");
        MIME.put("json", "application/json");
        MIME.put("svg", "image/svg+xml");
        MIME.put("png", "image/png");
        MIME.put("jpg", "image/jpeg");
        MIME.put("jpeg", "image/jpeg");
        MIME.put("webp", "image/webp");
        MIME.put("gif", "image/gif");
        MIME.put("ico", "image/x-icon");
        MIME.put("woff2", "font/woff2");
        MIME.put("woff", "font/woff");
        MIME.put("webmanifest", "application/manifest+json");
        MIME.put("txt", "text/plain");
    }

    private static String extOf(String path) {
        int slash = path.lastIndexOf('/');
        int dot = path.lastIndexOf('.');
        if (dot <= slash || dot == path.length() - 1) return "";
        return path.substring(dot + 1).toLowerCase();
    }

    private static boolean isText(String mime) {
        return mime.startsWith("text/")
            || mime.equals("application/javascript")
            || mime.equals("application/json")
            || mime.equals("application/manifest+json")
            || mime.equals("image/svg+xml");
    }

    private static byte[] readAllBytes(InputStream is) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = is.read(buf)) != -1) out.write(buf, 0, n);
        return out.toByteArray();
    }

    private String injectAppInfo(String html) {
        String script = "<script>window.__FIVEK_APP_INFO__=" + appInfoJson + ";</script>";
        Matcher m = HEAD_TAG.matcher(html);
        if (m.find()) {
            int at = m.end();
            return html.substring(0, at) + script + html.substring(at);
        }
        return script + html;
    }

    private String resolveAsset(String rawPath) {
        if (rawPath == null) return null;
        String path = rawPath;
        if (!path.equals(baseNoSlash) && !path.startsWith(basePath)) return null;
        String rel = path.equals(baseNoSlash) ? "" : path.substring(basePath.length());
        if (rel.endsWith("/")) rel = rel.substring(0, rel.length() - 1);
        if (rel.contains("..") || rel.contains("\\") || rel.startsWith("/")) return null;

        // Static files: css, js, images, bundled assets, vendor libraries and the service worker.
        if (rel.startsWith("css/") || rel.startsWith("js/") || rel.startsWith("img/")
            || rel.startsWith("assets/") || rel.startsWith("vendor/") || rel.equals("manifest.webmanifest")
            || rel.equals("sw.js")) {
            return rel;
        }

        if (rel.isEmpty()) return "index.html";
        if (rel.equals("course") || rel.equals("courses")) return rel.equals("course") ? "course.html" : "courses.html";
        if (rel.equals("results")) return "events.html";
        if (rel.startsWith("results/")) {
            String tail = rel.substring("results/".length());
            if (tail.equals("latest") || DATE_PATH.matcher(rel).matches()) return "event-detail.html";
            return null;
        }
        if (EVENT_PATH.matcher(rel).matches()) return "event-detail.html";
        if (RUNNER_PATH.matcher(rel).matches()) return "runner-profile.html";
        if (rel.equals("news")) return "news.html";
        if (rel.equals("walk")) return "walk.html";
        if (rel.equals("instalar")) return "app.html";
        if (rel.equals("offline")) return "offline.html";
        if (rel.equals("me") || rel.equals("my-profile")) return "me.html";
        if (rel.equals("activities") || rel.equals("me/activities")) return "me.html";
        if (rel.equals("challenges")) return "challenges.html";
        if (rel.equals("qr") || rel.equals("me/qr") || rel.equals("barcode") || rel.equals("me/barcode")) return "qr.html";
        if (rel.equals("login")) return "login.html";
        if (rel.equals("register")) return "register.html";
        if (rel.equals("forgot-password")) return "forgot-password.html";
        if (rel.equals("reset-password") || RESET_PATH.matcher(rel).matches()) return "reset-password.html";
        if (rel.equals("volunteer")) return "volunteer.html";
        if (rel.equals("admin")) return "admin.html";
        if (rel.equals("about")) return "about.html";
        if (rel.equals("privacy")) return "privacy.html";
        if (rel.equals("cookies")) return "cookies.html";
        if (rel.equals("terms")) return "terms.html";
        if (rel.equals("contact")) return "contact.html";
        if (rel.equals("safeguarding")) return "safeguarding.html";
        return null;
    }

    public WebResourceResponse intercept(WebResourceRequest request) {
        if (request == null) return null;
        String method = request.getMethod();
        if (method != null && !method.equalsIgnoreCase("GET")) return null;
        Uri uri = request.getUrl();
        if (uri == null) return null;
        if (!scheme.equalsIgnoreCase(uri.getScheme())) return null;
        if (host == null || !host.equalsIgnoreCase(uri.getHost())) return null;
        String asset = resolveAsset(uri.getPath());
        if (asset == null) return null;
        try {
            InputStream is = assets.open("public/" + asset);
            String ext = extOf(asset);
            String mime = MIME.get(ext);
            if (mime == null) mime = "application/octet-stream";
            String encoding = isText(mime) ? "utf-8" : null;
            if (ext.equals("html")) {
                byte[] raw;
                try {
                    raw = readAllBytes(is);
                } finally {
                    try { is.close(); } catch (IOException ignored) { }
                }
                String html = injectAppInfo(new String(raw, StandardCharsets.UTF_8));
                return new WebResourceResponse(mime, encoding, new ByteArrayInputStream(html.getBytes(StandardCharsets.UTF_8)));
            }
            return new WebResourceResponse(mime, encoding, is);
        } catch (IOException e) {
            return null;
        }
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        WebResourceResponse local = intercept(request);
        if (local != null) return local;
        return super.shouldInterceptRequest(view, request);
    }
}
