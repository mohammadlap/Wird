package com.mohammadlap.wird.notify;

import android.Manifest;
import android.app.NotificationManager;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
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
import java.util.concurrent.atomic.AtomicBoolean;

import org.json.JSONArray;
import org.json.JSONObject;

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

    private static final AtomicBoolean adhanDownloadInFlight = new AtomicBoolean(false);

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

        // --- Adhan diagnostics: why might the adhan not have sounded? ---
        NotifyStore.ensureChannels(ctx);
        JSObject channelImportance = new JSObject();
        channelImportance.put("adhan", NotifyStore.channelImportance(ctx, NotifyStore.CH_ADHAN));
        channelImportance.put("prayer", NotifyStore.channelImportance(ctx, NotifyStore.CH_PRAYER));
        channelImportance.put("prayerSilent", NotifyStore.channelImportance(ctx, NotifyStore.CH_PRAYER_SILENT));
        channelImportance.put("reminders", NotifyStore.channelImportance(ctx, NotifyStore.CH_REMINDERS));
        channelImportance.put("pinned", NotifyStore.channelImportance(ctx, NotifyStore.CH_PINNED));
        ret.put("channelImportance", channelImportance);
        ret.put("channelImportanceAdhan", NotifyStore.channelImportance(ctx, NotifyStore.CH_ADHAN));
        ret.put("channelImportancePrayer", NotifyStore.channelImportance(ctx, NotifyStore.CH_PRAYER));

        JSObject channelSoundEnabled = new JSObject();
        channelSoundEnabled.put("adhan", NotifyStore.channelSoundEnabled(ctx, NotifyStore.CH_ADHAN));
        channelSoundEnabled.put("prayer", NotifyStore.channelSoundEnabled(ctx, NotifyStore.CH_PRAYER));
        channelSoundEnabled.put("prayerSilent", NotifyStore.channelSoundEnabled(ctx, NotifyStore.CH_PRAYER_SILENT));
        channelSoundEnabled.put("reminders", NotifyStore.channelSoundEnabled(ctx, NotifyStore.CH_REMINDERS));
        channelSoundEnabled.put("pinned", NotifyStore.channelSoundEnabled(ctx, NotifyStore.CH_PINNED));
        ret.put("channelSoundEnabled", channelSoundEnabled);
        ret.put("channelSoundEnabledAdhan", NotifyStore.channelSoundEnabled(ctx, NotifyStore.CH_ADHAN));
        ret.put("channelSoundEnabledPrayer", NotifyStore.channelSoundEnabled(ctx, NotifyStore.CH_PRAYER));

        int dndFilter = NotificationManager.INTERRUPTION_FILTER_ALL;
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) dndFilter = nm.getCurrentInterruptionFilter();
        } catch (Exception e) {
            dndFilter = -1; // unreadable; dndFilterName reports "unknown"
        }
        ret.put("dndFilter", dndFilter);
        ret.put("dndFilterName", dndFilterName(dndFilter));

        int alarmVolume = 0;
        int alarmVolumeMax = 0;
        int ringerMode = AudioManager.RINGER_MODE_NORMAL;
        try {
            AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                alarmVolume = am.getStreamVolume(AudioManager.STREAM_ALARM);
                alarmVolumeMax = am.getStreamMaxVolume(AudioManager.STREAM_ALARM);
                ringerMode = am.getRingerMode();
            }
        } catch (Exception ignored) {}
        ret.put("alarmVolume", alarmVolume);
        ret.put("alarmVolumeMax", alarmVolumeMax);
        ret.put("alarmVolumePercent", alarmVolumeMax > 0
            ? Math.round(alarmVolume * 100f / alarmVolumeMax) : 0);
        ret.put("ringerMode", ringerMode);
        ret.put("ringerModeName", ringerMode == AudioManager.RINGER_MODE_SILENT ? "silent"
            : ringerMode == AudioManager.RINGER_MODE_VIBRATE ? "vibrate" : "normal");

        ret.put("adhanAudioState", NotifyStore.adhanAudioState(ctx));
        ret.put("adhanAudioError",
            NotifyStore.prefs(ctx).getString(NotifyStore.KEY_ADHAN_AUDIO_ERROR, ""));
        ret.put("lastAdhanAt", NotifyStore.prefs(ctx).getLong(NotifyStore.KEY_LAST_ADHAN_AT, 0));
        ret.put("lastAdhanOk", NotifyStore.prefs(ctx).getBoolean(NotifyStore.KEY_LAST_ADHAN_OK, false));
        ret.put("lastAdhanSource",
            NotifyStore.prefs(ctx).getString(NotifyStore.KEY_LAST_ADHAN_SOURCE, ""));
        ret.put("lastAdhanError",
            NotifyStore.prefs(ctx).getString(NotifyStore.KEY_LAST_ADHAN_ERROR, ""));

        ret.put("widgetPinSupported", WirdWidgetProvider.pinSupported(ctx));
        ret.put("widgetCount", WirdWidgetProvider.widgetCount(ctx));
        ret.put("followUpPendingCount", NotifyStore.followUpPendingCount(ctx));
        call.resolve(ret);
    }

    private static String dndFilterName(int filter) {
        switch (filter) {
            case NotificationManager.INTERRUPTION_FILTER_ALL: return "all";
            case NotificationManager.INTERRUPTION_FILTER_PRIORITY: return "priority";
            case NotificationManager.INTERRUPTION_FILTER_NONE: return "none";
            case NotificationManager.INTERRUPTION_FILTER_ALARMS: return "alarms";
            default: return "unknown";
        }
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
            NotifyStore.updateWidget(getContext());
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
            NotifyStore.rescheduleFollowUpSnooze(ctx);
            NotifyStore.updateWidget(ctx);
        } catch (Exception e) {
            NotifyStore.recordError(ctx, "syncSchedule", e);
            call.reject("syncSchedule failed: " + e.getMessage(), e);
            return;
        }

        String audioUrl = config.optString("adhanAudioUrl", "");
        if (audioUrl != null && audioUrl.startsWith("https://")) {
            // Retries here whenever the previous download failed or the
            // saved file is missing/invalid, not only on URL change.
            maybeDownloadAdhanAudio(ctx, audioUrl);
        } else if (!NotifyStore.adhanAudioReady(ctx)
                && !"downloading".equals(NotifyStore.adhanAudioState(ctx))) {
            NotifyStore.setAdhanAudioState(ctx, "bundled", null);
        }

        JSObject ret = new JSObject();
        ret.put("armed", nextAt > 0);
        ret.put("nextAt", nextAt);
        ret.put("scheduledCount", NotifyStore.scheduledCount(ctx));
        ret.put("error", NotifyStore.prefs(ctx).getString(NotifyStore.KEY_LAST_ERROR, ""));
        ret.put("exactAlarm", NotifyStore.exactAlarmsAllowed(ctx) ? "granted" : "denied");
        ret.put("adhanAudioReady", NotifyStore.adhanAudioReady(ctx));
        ret.put("adhanAudioState", NotifyStore.adhanAudioState(ctx));
        call.resolve(ret);
    }

    /**
     * Downloads the muezzin file in the background with full state
     * tracking. The new file is validated (complete download + parseable
     * audio with positive duration) before it replaces anything, and the
     * previous good file is kept if the new one fails. A failure leaves
     * the saved URL untouched, so the next syncSchedule retries.
     */
    private void maybeDownloadAdhanAudio(Context ctx, String audioUrl) {
        String savedUrl = NotifyStore.prefs(ctx).getString(NotifyStore.KEY_ADHAN_AUDIO_URL, "");
        if (audioUrl.equals(savedUrl) && NotifyStore.adhanAudioReady(ctx)) {
            if (!"ready".equals(NotifyStore.adhanAudioState(ctx))) {
                NotifyStore.setAdhanAudioState(ctx, "ready", "");
            }
            return;
        }
        if (!adhanDownloadInFlight.compareAndSet(false, true)) return;
        NotifyStore.setAdhanAudioState(ctx, "downloading", null);
        new Thread(() -> {
            HttpURLConnection conn = null;
            File tmp = new File(ctx.getFilesDir(), "adhan_audio.tmp");
            try {
                URL url = new URL(audioUrl);
                conn = (HttpURLConnection) url.openConnection();
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(60000);
                conn.setInstanceFollowRedirects(true);
                int code = conn.getResponseCode();
                if (code != 200) throw new Exception("HTTP " + code);
                long contentLength = conn.getContentLengthLong();
                long total = 0;
                try (InputStream in = conn.getInputStream();
                     FileOutputStream out = new FileOutputStream(tmp)) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        out.write(buf, 0, n);
                        total += n;
                        if (total > 30_000_000L) throw new Exception("file too large");
                    }
                }
                if (contentLength > 0 && total != contentLength) {
                    throw new Exception("incomplete download: " + total + "/" + contentLength + " bytes");
                }
                if (!NotifyStore.isValidAudioFile(tmp)) {
                    throw new Exception("downloaded file failed integrity check (" + total + " bytes)");
                }
                File dest = NotifyStore.adhanAudioFile(ctx);
                File backup = new File(ctx.getFilesDir(), "adhan_audio.bak");
                if (backup.exists()) backup.delete();
                boolean hadDest = dest.exists();
                if (hadDest && !dest.renameTo(backup)) {
                    throw new Exception("could not move previous adhan file aside");
                }
                if (!tmp.renameTo(dest)) {
                    if (hadDest) backup.renameTo(dest); // restore previous good file
                    throw new Exception("could not install downloaded adhan file");
                }
                if (backup.exists()) backup.delete();
                NotifyStore.prefs(ctx).edit()
                    .putString(NotifyStore.KEY_ADHAN_AUDIO_URL, audioUrl)
                    .remove(NotifyStore.KEY_ADHAN_AUDIO_VALID_SIG)
                    .apply();
                NotifyStore.setAdhanAudioState(ctx, "ready", "");
            } catch (Exception e) {
                try { if (tmp.exists()) tmp.delete(); } catch (Exception ignored) {}
                String error = e.getClass().getSimpleName()
                    + (e.getMessage() != null ? " " + e.getMessage() : "");
                // Keep reporting "ready" if the previous good file is still
                // usable; the error stays visible and the next sync retries.
                boolean previousReady = NotifyStore.adhanAudioReady(ctx);
                NotifyStore.setAdhanAudioState(ctx, previousReady ? "ready" : "failed", error);
                NotifyStore.recordError(ctx, "adhanAudioDownload", e);
            } finally {
                if (conn != null) conn.disconnect();
                adhanDownloadInFlight.set(false);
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
            service.putExtra("test", true);
            service.putExtra("testToken", System.currentTimeMillis());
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


    /**
     * Starts a test adhan and waits (off the UI thread, up to ~4s) for
     * AdhanService to confirm the player is actually playing.
     * Resolves {ok, playing, source, error, alarmVolume, alarmVolumeMax};
     * ok/playing are true only on confirmed playback, source is
     * downloaded|bundled|channel (channel = foreground start failed and a
     * loud notification was posted instead, playback unconfirmed).
     */
    @PluginMethod
    public void testAdhan(PluginCall call) {
        Context ctx = getContext();
        NotifyStore.ensureChannels(ctx);
        final long token = System.nanoTime();
        NotifyStore.prefs(ctx).edit()
            .putLong(NotifyStore.KEY_ADHAN_TEST_TOKEN, 0L)
            .putBoolean(NotifyStore.KEY_ADHAN_TEST_PLAYING, false)
            .putString(NotifyStore.KEY_ADHAN_TEST_SOURCE, "")
            .putString(NotifyStore.KEY_ADHAN_TEST_ERROR, "")
            .commit();

        Intent service = new Intent(ctx, AdhanService.class);
        service.putExtra("title", "وِرد | تجربة الأذان");
        service.putExtra("body", "هكذا سيصلك الأذان عند دخول وقت الصلاة");
        service.putExtra("test", true);
        service.putExtra("testToken", token);
        try {
            ContextCompat.startForegroundService(ctx, service);
        } catch (Exception e) {
            NotifyStore.recordError(ctx, "testAdhanService", e);
            boolean posted = NotifyStore.postNotification(ctx, NotifyStore.TEST_ID, NotifyStore.CH_ADHAN,
                "وِرد | تجربة الأذان", "هكذا سيصلك الأذان عند دخول وقت الصلاة", "prayer", true);
            JSObject ret = adhanTestResult(ctx, false, "channel",
                "foreground start failed: " + e.getClass().getSimpleName()
                    + (posted ? "" : "; channel post failed"));
            call.resolve(ret);
            return;
        }

        new Thread(() -> {
            long deadline = System.currentTimeMillis() + 4000;
            boolean confirmed = false;
            boolean playing = false;
            String source = "";
            String error = "";
            while (System.currentTimeMillis() < deadline) {
                if (NotifyStore.prefs(ctx).getLong(NotifyStore.KEY_ADHAN_TEST_TOKEN, 0L) == token) {
                    confirmed = true;
                    playing = NotifyStore.prefs(ctx).getBoolean(NotifyStore.KEY_ADHAN_TEST_PLAYING, false);
                    source = NotifyStore.prefs(ctx).getString(NotifyStore.KEY_ADHAN_TEST_SOURCE, "");
                    error = NotifyStore.prefs(ctx).getString(NotifyStore.KEY_ADHAN_TEST_ERROR, "");
                    break;
                }
                try { Thread.sleep(100); } catch (InterruptedException ie) { break; }
            }
            if (!confirmed) {
                error = "timeout waiting for playback confirmation";
            }
            call.resolve(adhanTestResult(ctx, playing, source, error == null ? "" : error));
        }).start();
    }

    private JSObject adhanTestResult(Context ctx, boolean playing, String source, String error) {
        int alarmVolume = 0;
        int alarmVolumeMax = 0;
        try {
            AudioManager am = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                alarmVolume = am.getStreamVolume(AudioManager.STREAM_ALARM);
                alarmVolumeMax = am.getStreamMaxVolume(AudioManager.STREAM_ALARM);
            }
        } catch (Exception ignored) {}
        JSObject ret = new JSObject();
        ret.put("ok", playing);
        ret.put("playing", playing);
        ret.put("source", source == null ? "" : source);
        ret.put("error", error == null ? "" : error);
        ret.put("alarmVolume", alarmVolume);
        ret.put("alarmVolumeMax", alarmVolumeMax);
        return ret;
    }

    /**
     * Opens the system settings page for one notification channel.
     * Accepts {channel: "adhan"|"prayer"|"prayerSilent"|"silent"|
     * "reminders"|"pinned"} or a full channel id. Resolves {ok, channel}.
     */
    @PluginMethod
    public void openChannelSettings(PluginCall call) {
        Context ctx = getContext();
        String requested = call.getString("channel", "adhan");
        String channelId = resolveChannelId(requested);
        NotifyStore.ensureChannels(ctx);
        boolean ok = false;
        String error = "";
        try {
            Intent intent;
            if (Build.VERSION.SDK_INT >= 26) {
                intent = new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS);
                intent.putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName());
                intent.putExtra(Settings.EXTRA_CHANNEL_ID, channelId);
            } else {
                intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                intent.putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName());
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            ok = true;
        } catch (Exception e) {
            error = e.getClass().getSimpleName()
                + (e.getMessage() != null ? " " + e.getMessage() : "");
            try {
                Intent fallback = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
                fallback.putExtra(Settings.EXTRA_APP_PACKAGE, ctx.getPackageName());
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(fallback);
                ok = true;
            } catch (Exception ignored) {}
        }
        JSObject ret = new JSObject();
        ret.put("ok", ok);
        ret.put("channel", channelId);
        ret.put("error", ok ? "" : error);
        call.resolve(ret);
    }

    private static String resolveChannelId(String channel) {
        if (channel == null) return NotifyStore.CH_ADHAN;
        switch (channel) {
            case "adhan": return NotifyStore.CH_ADHAN;
            case "prayer": return NotifyStore.CH_PRAYER;
            case "prayerSilent":
            case "silent": return NotifyStore.CH_PRAYER_SILENT;
            case "reminders": return NotifyStore.CH_REMINDERS;
            case "pinned": return NotifyStore.CH_PINNED;
            default: return channel; // assume a full channel id
        }
    }

    /**
     * Returns pending follow-up completions recorded from the
     * "نعم، صليت" notification action and clears them atomically.
     * Resolves {actions: [{prayerKey, dateKey, at}], count}.
     */
    @PluginMethod
    public void consumeFollowUpActions(PluginCall call) {
        JSONArray pending = NotifyStore.consumeFollowUpCompletions(getContext());
        JSArray actions = new JSArray();
        for (int i = 0; i < pending.length(); i++) {
            JSONObject item = pending.optJSONObject(i);
            if (item == null) continue;
            JSObject action = new JSObject();
            action.put("prayerKey", item.optString("prayerKey", ""));
            action.put("dateKey", item.optString("dateKey", ""));
            action.put("at", item.optLong("at", 0));
            actions.put(action);
        }
        JSObject ret = new JSObject();
        ret.put("actions", actions);
        ret.put("count", actions.length());
        call.resolve(ret);
    }

    /**
     * Asks the launcher to pin the Wird widget (API 26+ launchers that
     * support it show a confirmation dialog). Resolves {ok, supported};
     * ok means the request was accepted, not that pinning completed.
     */
    @PluginMethod
    public void requestPinWidget(PluginCall call) {
        Context ctx = getContext();
        boolean supported = WirdWidgetProvider.pinSupported(ctx);
        boolean ok = false;
        String error = "";
        if (supported && Build.VERSION.SDK_INT >= 26) {
            try {
                AppWidgetManager manager = AppWidgetManager.getInstance(ctx);
                if (manager != null) {
                    Bundle extras = new Bundle();
                    try {
                        extras.putParcelable(AppWidgetManager.EXTRA_APPWIDGET_PREVIEW,
                            WirdWidgetProvider.buildViews(ctx));
                    } catch (Exception ignored) {}
                    ok = manager.requestPinAppWidget(
                        new ComponentName(ctx, WirdWidgetProvider.class), extras, null);
                }
            } catch (Exception e) {
                error = e.getClass().getSimpleName()
                    + (e.getMessage() != null ? " " + e.getMessage() : "");
            }
        }
        JSObject ret = new JSObject();
        ret.put("ok", ok);
        ret.put("supported", supported);
        ret.put("error", error);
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
