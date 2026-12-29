package com.peekaverse.peekamind;

import android.content.Context;
import android.content.pm.ApplicationInfo;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Test-only local simulation. It never uses Play Billing or records real ownership. */
@CapacitorPlugin(name = "DebugPurchase")
public class DebugPurchasePlugin extends Plugin {
    private boolean debugEnabled() {
        return (getContext().getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
    }
    private JSObject state() {
        JSObject result = new JSObject();
        boolean enabled = debugEnabled();
        result.put("available", enabled);
        result.put("purchased", enabled && getContext().getSharedPreferences("peekamind_debug_shop", Context.MODE_PRIVATE).getBoolean("lumi", false));
        return result;
    }
    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(state());
    }
    @PluginMethod
    public void purchase(PluginCall call) {
        if (!debugEnabled()) {
            call.reject("Simulation is disabled in release builds");
            return;
        }
        boolean saved = getContext().getSharedPreferences("peekamind_debug_shop", Context.MODE_PRIVATE)
            .edit().putBoolean("lumi", true).commit();
        if (!saved) { call.reject("Could not save simulation"); return; }
        call.resolve(state());
    }
    @PluginMethod
    public void reset(PluginCall call) {
        if (!debugEnabled()) { call.reject("Simulation is disabled in release builds"); return; }
        boolean saved = getContext().getSharedPreferences("peekamind_debug_shop", Context.MODE_PRIVATE)
            .edit().remove("lumi").commit();
        if (!saved) { call.reject("Could not reset simulation"); return; }
        call.resolve(state());
    }
}
