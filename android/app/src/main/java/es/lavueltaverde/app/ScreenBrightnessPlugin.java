package es.lavueltaverde.app;

import android.view.Window;
import android.view.WindowManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Sets the screen brightness for the current window.
 * brightness: 0..1 sets a level, -1 restores the system default.
 */
@CapacitorPlugin(name = "ScreenBrightness")
public class ScreenBrightnessPlugin extends Plugin {

    @PluginMethod
    public void set(PluginCall call) {
        Float value = call.getFloat("brightness");
        if (value == null) {
            call.reject("brightness required");
            return;
        }
        final float level = Math.max(-1f, Math.min(1f, value));
        getActivity().runOnUiThread(() -> {
            Window window = getActivity().getWindow();
            WindowManager.LayoutParams params = window.getAttributes();
            params.screenBrightness = level;
            window.setAttributes(params);
        });
        call.resolve();
    }
}
