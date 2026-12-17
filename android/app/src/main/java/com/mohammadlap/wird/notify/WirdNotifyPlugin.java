package com.mohammadlap.wird.notify;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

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
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Capacitor bridge for Wird's native notification engine:
 * adhan alarms with sound, pinned next-prayer notification, and
 * salawat/dhikr reminders that fire while the app is closed.
 */
@CapacitorPlugin(
    name = "WirdNotify",
    permissions = {
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class WirdNotifyPlugin extends Plugin {

    @PluginMethod
    public void getStatus(PluginCall call) {
        Context ctx = getContext();
        JSObject ret = new JSObject();
        PermissionState state = getPermissionState("notifications");
        String display;
        if (Build.VERSION.SDK_INT < 33 || NotifyStore.notificationsGranted(ctx)) {
            display = "granted";
        } else if (!NotifyStore.prefs(ctx).getBoolean(NotifyStore.KEY_PERM_REQUESTED, false)) {
            // Never asked yet. Capacitor/Android report this like a denial
            // (rationale=false), which previously made JS skip the prompt.
            display = "prompt";
        } else if (getActivity() != null && ActivityCompat.shouldShowRequestPermissionRationale(
                getActivity(), Manifest.permission.POST_NOTIFICATIONS)) {
            display = "prompt-with-rationale";
        } else if (state == PermissionState.DENIED) {
            display = "denied";
        } else {
            display = "prompt";
        }
        ret.put("display", display);
        ret.put("scheduledCount", NotifyStore.scheduledCount(ctx));
        ret.put("nextAlarmAt", NotifyStore.nextAlarmAt(ctx));
        ret.put("lastSyncAt", NotifyStore.prefs(ctx).getLong(NotifyStore.KEY_LAST_SYNC_AT, 0));
        ret.put("lastError", NotifyStore.prefs(ctx).getString(NotifyStore.KEY_LAST_ERROR, ""));
        try {
            android.app.NotificationManager nm = (android.app.NotificationManager)
                ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            ret.put("notificationsEnabled", nm != null && nm.areNotificationsEnabled());
        } catch (Exception e) {
            ret.put("notificationsEnabled", NotifyStore.notificationsGranted(ctx));
        }
        ret.put("exactAlarm", NotifyStore.exactAlarmsAllowed(ctx) ? "granted" : "denied");
        ret.put("adhanAudioReady", NotifyStore.adhanAudioReady(ctx));
        ret.put("sdk", Build.VERSION.SDK_INT);
        boolean batteryOptimized = false;
        try {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (pm != null) batteryOptimized = !pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
        } catch (Exception ignored) {}
        ret.put("batteryOptimized", batteryOptimized);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPermissions(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || NotifyStore.notificationsGranted(getContext())) {
            getStatus(call);
            return;
        }
        NotifyStore.prefs(getContext()).edit()
            .putBoolean(NotifyStore.KEY_PERM_REQUESTED, true).apply();
        try {
            requestPermissionForAlias("notifications", call, "permissionCallback");
        } catch (Exception e) {
            NotifyStore.recordError(getContext(), "requestPermissions", e);
            call.reject("requestPermissions failed: " + e.getMessage(), e);
        }
    }

    @PermissionCallback
    private void permissionCallback(PluginCall call) {
        // Re-arm now that posting may be allowed.
        try {
            NotifyStore.ensureChannels(getContext());
            NotifyStore.refreshPinned(getContext());
            NotifyStore.armNextAlarm(getContext());
        } catch (Exception ignored) {}
        getStatus(call);
    }

    @PluginMethod
    public void openAppSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            intent.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        } catch (Exception e) {
            try {
                Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                intent.setData(Uri.parse("package:" + getContext().getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            } catch (Exception ignored) {}
        }
        call.resolve();
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= 31) {
                Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                intent.setData(Uri.parse("package:" + getContext().getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            }
        } catch (Exception ignored) {}
        call.resolve();
    }

    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        } catch (Exception ignored) {}
        call.resolve();
    }

    @PluginMethod
    public void syncSchedule(PluginCall call) {
        Context ctx = getContext();
        JSObject config = call.getObject("config");
        if (config == null) {
            call.reject("Missing config");
            return;
        }
        long nextAt;
        try {
            NotifyStore.saveConfig(ctx, config.toString());
            NotifyStore.ensureChannels(ctx);
            NotifyStore.refreshPinned(ctx);
            nextAt = NotifyStore.armNextAlarm(ctx);
        } catch (Exception e) {
            NotifyStore.recordError(ctx, "syncSchedule", e);
            call.reject("syncSchedule failed: " + e.getMessage(), e);
            return;
        }

        String audioUrl = config.optString("adhanAudioUrl", "");
        if (audioUrl != null && audioUrl.startsWith("https://")) {
            maybeDownloadAdhanAudio(ctx, audioUrl);
        }

        JSObject ret = new JSObject();
        ret.put("armed", nextAt > 0);
        ret.put("nextAt", nextAt);
        ret.put("scheduledCount", NotifyStore.scheduledCount(ctx));
        ret.put("error", NotifyStore.prefs(ctx).getString(NotifyStore.KEY_LAST_ERROR, ""));
        ret.put("exactAlarm", NotifyStore.exactAlarmsAllowed(ctx) ? "granted" : "denied");
        ret.put("adhanAudioReady", NotifyStore.adhanAudioReady(ctx));
        call.resolve(ret);
    }

    private void maybeDownloadAdhanAudio(Context ctx, String audioUrl) {
        String savedUrl = NotifyStore.prefs(ctx).getString("adhan_audio_url", "");
        if (audioUrl.equals(savedUrl) && NotifyStore.adhanAudioReady(ctx)) return;
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                URL url = new URL(audioUrl);
                conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(60000);
                conn.setInstanceFollowRedirects(true);
                if (conn.getResponseCode() != 200) return;
                File tmp = new File(ctx.getFilesDir(), "adhan_audio.tmp");
                try (InputStream in = conn.getInputStream();
                     FileOutputStream out = new FileOutputStream(tmp)) {
                    byte[] buf = new byte[16384];
                    int n;
                    long total = 0;
                    while ((n = in.read(buf)) != -1) {
                        out.write(buf, 0, n);
                        total += n;
                        if (total > 30_000_000L) throw new Exception("file too large");
                    }
                }
                if (tmp.length() > 50_000) {
                    File dest = NotifyStore.adhanAudioFile(ctx);
                    if (dest.exists()) dest.delete();
                    if (tmp.renameTo(dest)) {
                        NotifyStore.prefs(ctx).edit().putString("adhan_audio_url", audioUrl).apply();
                    }
                } else {
                    tmp.delete();
                }
            } catch (Exception ignored) {
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    @PluginMethod
    public void testNotification(PluginCall call) {
        Context ctx = getContext();
        String kind = call.getString("kind", "reminder");
        NotifyStore.ensureChannels(ctx);
        boolean posted = false;
        if ("adhan".equals(kind)) {
            Intent service = new Intent(ctx, AdhanService.class);
            service.putExtra("title", "وِرد | تجربة الأذان");
            service.putExtra("body", "هكذا سيصلك الأذان عند دخول وقت الصلاة");
            try {
                ContextCompat.startForegroundService(ctx, service);
                posted = true;
            } catch (Exception e) {
                NotifyStore.recordError(ctx, "testAdhanService", e);
                posted = NotifyStore.postNotification(ctx, NotifyStore.TEST_ID, NotifyStore.CH_ADHAN,
                    "وِرد | تجربة الأذان", "هكذا سيصلك الأذان عند دخول وقت الصلاة", "prayer", true);
            }
        } else {
            posted = NotifyStore.postNotification(ctx, NotifyStore.TEST_ID, NotifyStore.CH_REMINDERS,
                "وِرد | اللهم صلِّ على محمد ﷺ",
                "تجربة إشعار: ألا بذكر الله تطمئن القلوب", "tasbih", false);
        }
        JSObject ret = new JSObject();
        ret.put("posted", posted);
        ret.put("error", posted ? "" : NotifyStore.prefs(ctx).getString(NotifyStore.KEY_LAST_ERROR, "permission-denied"));
        call.resolve(ret);
    }


    @PluginMethod
    public void postNow(PluginCall call) {
        Context ctx = getContext();
        String title = call.getString("title", "وِرد");
        String body = call.getString("body", "");
        String route = call.getString("route", "home");
        String channel = "prayer".equals(route) ? NotifyStore.CH_PRAYER : NotifyStore.CH_REMINDERS;
        int id = 7300 + (int) ((System.currentTimeMillis() / 1000) % 500);
        boolean posted = NotifyStore.postNotification(ctx, id, channel, title, body, route, "prayer".equals(route));
        JSObject ret = new JSObject();
        ret.put("posted", posted);
        ret.put("error", posted ? "" : NotifyStore.prefs(ctx).getString(NotifyStore.KEY_LAST_ERROR, ""));
        call.resolve(ret);
    }

    @PluginMethod
    public void stopAdhan(PluginCall call) {
        try {
            Intent service = new Intent(getContext(), AdhanService.class);
            service.setAction(AdhanService.ACTION_STOP);
            getContext().startService(service);
        } catch (Exception ignored) {}
        call.resolve();
    }

    @PluginMethod
    public void consumeRoute(PluginCall call) {
        String route = NotifyStore.consumePendingRoute(getContext());
        JSObject ret = new JSObject();
        ret.put("route", route);
        call.resolve(ret);
    }
}
