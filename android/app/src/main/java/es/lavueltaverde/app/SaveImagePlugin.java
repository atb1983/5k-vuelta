package es.lavueltaverde.app;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

/**
 * Saves a base64 PNG to the device Pictures folder and returns a cache file URI
 * that can be shared with other apps. No storage permission is needed on Android 10+.
 */
@CapacitorPlugin(
    name = "SaveImage",
    permissions = @Permission(strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE }, alias = "storage")
)
public class SaveImagePlugin extends Plugin {

    @PluginMethod
    public void savePng(PluginCall call) {
        String data = call.getString("data");
        if (data == null || data.trim().isEmpty()) {
            call.reject("IMAGE_DATA_REQUIRED", "IMAGE_DATA_REQUIRED");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q && getPermissionState("storage") != PermissionState.GRANTED) {
            requestPermissionForAlias("storage", call, "storagePermissionCallback");
            return;
        }
        savePngNow(call);
    }

    @PermissionCallback
    private void storagePermissionCallback(PluginCall call) {
        if (getPermissionState("storage") == PermissionState.GRANTED) {
            savePngNow(call);
        } else {
            call.reject("STORAGE_PERMISSION_DENIED", "STORAGE_PERMISSION_DENIED");
        }
    }

    private void savePngNow(PluginCall call) {
        String data = call.getString("data");
        String raw = String.valueOf(data == null ? "" : data).trim();
        int comma = raw.indexOf(',');
        if (raw.startsWith("data:") && comma > 0) raw = raw.substring(comma + 1);
        String filename = safeFilename(call.getString("filename", "qr.png"));
        byte[] bytes;
        try {
            bytes = Base64.decode(raw, Base64.DEFAULT);
        } catch (Exception e) {
            call.reject("IMAGE_DATA_INVALID", "IMAGE_DATA_INVALID", e);
            return;
        }
        if (bytes.length == 0) {
            call.reject("IMAGE_DATA_INVALID", "IMAGE_DATA_INVALID");
            return;
        }
        try {
            File cacheFile = new File(getContext().getCacheDir(), filename);
            try (FileOutputStream out = new FileOutputStream(cacheFile)) {
                out.write(bytes);
            }
            String location;
            String contentUri = "";
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Images.Media.DISPLAY_NAME, filename);
                values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/5K La Vuelta Verde");
                values.put(MediaStore.Images.Media.IS_PENDING, 1);
                ContentResolver resolver = getContext().getContentResolver();
                Uri saved = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                if (saved == null) throw new Exception("MediaStore insert failed");
                try (OutputStream out = resolver.openOutputStream(saved)) {
                    if (out == null) throw new Exception("MediaStore output stream unavailable");
                    out.write(bytes);
                }
                values.clear();
                values.put(MediaStore.Images.Media.IS_PENDING, 0);
                resolver.update(saved, values, null, null);
                contentUri = saved.toString();
                location = "Pictures/5K La Vuelta Verde/" + filename;
            } else {
                File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "5K La Vuelta Verde");
                if (!dir.exists() && !dir.mkdirs()) throw new Exception("Cannot create Pictures folder");
                File saved = new File(dir, filename);
                try (FileOutputStream out = new FileOutputStream(saved)) {
                    out.write(bytes);
                }
                MediaScannerConnection.scanFile(getContext(), new String[] { saved.getAbsolutePath() }, new String[] { "image/png" }, null);
                contentUri = Uri.fromFile(saved).toString();
                location = "Pictures/5K La Vuelta Verde/" + filename;
            }
            JSObject ret = new JSObject();
            ret.put("filename", filename);
            ret.put("location", location);
            ret.put("uri", contentUri);
            ret.put("fileUri", Uri.fromFile(cacheFile).toString());
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("No se pudo guardar la imagen: " + e.getMessage(), "IMAGE_SAVE_FAILED", e);
        }
    }

    private static String safeFilename(String value) {
        String name = String.valueOf(value == null ? "" : value).replaceAll("[^a-zA-Z0-9._-]", "-");
        if (name.isEmpty()) name = "qr.png";
        if (!name.toLowerCase().endsWith(".png")) name = name + ".png";
        return name;
    }
}
