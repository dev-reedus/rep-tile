package dev.reedus.reptile;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

public class MainActivity extends BridgeActivity {

    @CapacitorPlugin(name = "DiaryStorage")
    public static class DiaryStorage extends Plugin {
        @PluginMethod
        public void available(PluginCall call) {
            JSObject result = new JSObject();
            result.put("bytes", getContext().getFilesDir().getUsableSpace());
            call.resolve(result);
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(DiaryStorage.class);
        registerPlugin(LiveRest.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        NavigationBarBackdrop.install(this);
    }
}
