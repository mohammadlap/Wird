package com.mohammadlap.wird.notify;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.widget.RemoteViews;

import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;

import com.mohammadlap.wird.MainActivity;
import com.mohammadlap.wird.R;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;

/**
 * Wird native notification engine.
 * JS computes a concrete 14-day schedule (prayer adhans, pre-alerts,
 * salawat/dhikr reminders, daily adhkar, pinned-notification boundaries)
 * and hands it over as JSON. Native code persists it, arms only the next
 * alarm, and re-arms the following one each time an alarm fires, so the
 * chain keeps working while the app is closed. Boot/time changes re-arm.
 */
public final class NotifyStore {
    public static final String CH_ADHAN = "wird_adhan_v2";
    public static final String CH_PRAYER = "wird_prayer_v2";
    public static final String CH_PRAYER_SILENT = "wird_prayer_silent_v2";
    public static final String CH_REMINDERS = "wird_reminders_v2";
    public static final String CH_PINNED = "wird_pinned_v2";

    public static final int PINNED_ID = 7001;
    public static final int ADHAN_SERVICE_ID = 7002;
    public static final int TEST_ID = 7003;
    private static final int ALARM_REQUEST_CODE = 7100;

    private static final String PREFS = "wird_notify";
    private static final String KEY_CONFIG = "config_json";
    private static final String KEY_PENDING_ROUTE = "pending_route";
    public static final String KEY_LAST_ERROR = "last_error";
    public static final String KEY_LAST_SYNC_AT = "last_sync_at";
    public static final String KEY_PERM_REQUESTED = "perm_requested";

    private NotifyStore() {}

    public static SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static void saveConfig(Context ctx, String json) {
        prefs(ctx).edit().putString(KEY_CONFIG, json)
            .putLong(KEY_LAST_SYNC_AT, System.currentTimeMillis()).apply();
    }

    public static void recordError(Context ctx, String where, Exception e) {
        try {
            prefs(ctx).edit().putString(KEY_LAST_ERROR,
                where + ": " + (e == null ? "unknown" : e.getClass().getSimpleName() + " " + e.getMessage())).apply();
        } catch (Exception ignored) {}
    }

    public static void clearError(Context ctx) {
        try { prefs(ctx).edit().remove(KEY_LAST_ERROR).apply(); } catch (Exception ignored) {}
    }

    public static int scheduledCount(Context ctx) {
        JSONObject config = loadConfig(ctx);
        JSONArray alarms = config != null ? config.optJSONArray("alarms") : null;
        if (alarms == null) return 0;
        long now = System.currentTimeMillis();
        int count = 0;
        for (int i = 0; i < alarms.length(); i++) {
            JSONObject a = alarms.optJSONObject(i);
            if (a != null && a.optLong("at", 0) > now) count++;
        }
        return count;
    }

    public static long nextAlarmAt(Context ctx) {
        JSONObject config = loadConfig(ctx);
        JSONArray alarms = config != null ? config.optJSONArray("alarms") : null;
        if (alarms == null) return -1;
        long now = System.currentTimeMillis();
        long next = Long.MAX_VALUE;
        for (int i = 0; i < alarms.length(); i++) {
            JSONObject a = alarms.optJSONObject(i);
            if (a == null) continue;
            long at = a.optLong("at", 0);
            if (at > now && at < next) next = at;
        }
        return next == Long.MAX_VALUE ? -1 : next;
    }

    public static JSONObject loadConfig(Context ctx) {
        try {
            String raw = prefs(ctx).getString(KEY_CONFIG, null);
            if (raw == null) return null;
            return new JSONObject(raw);
        } catch (Exception e) {
            return null;
        }
    }

    public static void savePendingRoute(Context ctx, String route) {
        if (route == null || route.isEmpty()) return;
        prefs(ctx).edit().putString(KEY_PENDING_ROUTE, route).apply();
    }

    public static String consumePendingRoute(Context ctx) {
        String route = prefs(ctx).getString(KEY_PENDING_ROUTE, null);
        if (route != null) prefs(ctx).edit().remove(KEY_PENDING_ROUTE).apply();
        return route;
    }

    public static File adhanAudioFile(Context ctx) {
        return new File(ctx.getFilesDir(), "adhan_audio.mp3");
    }

    public static boolean adhanAudioReady(Context ctx) {
        File f = adhanAudioFile(ctx);
        return f.exists() && f.length() > 50_000;
    }

    public static boolean notificationsGranted(Context ctx) {
        if (Build.VERSION.SDK_INT < 33) return true;
        return ContextCompat.checkSelfPermission(ctx, android.Manifest.permission.POST_NOTIFICATIONS)
            == PackageManager.PERMISSION_GRANTED;
    }

    public static boolean exactAlarmsAllowed(Context ctx) {
        if (Build.VERSION.SDK_INT < 31) return true;
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        return am != null && am.canScheduleExactAlarms();
    }

    public static void ensureChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Uri tone = Uri.parse("android.resource://" + ctx.getPackageName() + "/" + R.raw.wird_adhan_tone);
        AudioAttributes alarmAttrs = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();

        NotificationChannel adhan = new NotificationChannel(
            CH_ADHAN, "الأذان ومواقيت الصلاة", NotificationManager.IMPORTANCE_HIGH);
        adhan.setDescription("إشعار دخول وقت الصلاة مع صوت الأذان");
        adhan.setSound(tone, alarmAttrs);
        adhan.enableVibration(true);
        adhan.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(adhan);

        NotificationChannel prayer = new NotificationChannel(
            CH_PRAYER, "تنبيهات الصلاة", NotificationManager.IMPORTANCE_HIGH);
        prayer.setDescription("التنبيه المسبق قبل دخول وقت الصلاة");
        prayer.enableVibration(true);
        prayer.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(prayer);

        NotificationChannel silent = new NotificationChannel(
            CH_PRAYER_SILENT, "مواقيت الصلاة (صامت)", NotificationManager.IMPORTANCE_DEFAULT);
        silent.setDescription("تنبيهات مواقيت الصلاة دون صوت");
        silent.setSound(null, null);
        nm.createNotificationChannel(silent);

        NotificationChannel reminders = new NotificationChannel(
            CH_REMINDERS, "الصلاة على النبي والذكر", NotificationManager.IMPORTANCE_DEFAULT);
        reminders.setDescription("تذكيرات الصلاة على النبي ﷺ وذكر الله والأذكار اليومية");
        reminders.enableVibration(true);
        nm.createNotificationChannel(reminders);

        NotificationChannel pinned = new NotificationChannel(
            CH_PINNED, "الصلاة القادمة (مثبت)", NotificationManager.IMPORTANCE_LOW);
        pinned.setDescription("إشعار مثبت يعرض الصلاة القادمة والوقت المتبقي لها");
        pinned.setSound(null, null);
        pinned.enableVibration(false);
        pinned.setShowBadge(false);
        nm.createNotificationChannel(pinned);
    }

    private static PendingIntent alarmPendingIntent(Context ctx, int alarmId) {
        Intent intent = new Intent(ctx, AlarmReceiver.class);
        intent.setAction("com.mohammadlap.wird.ALARM_FIRE");
        intent.putExtra("alarmId", alarmId);
        return PendingIntent.getBroadcast(
            ctx, ALARM_REQUEST_CODE, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Arms the next future alarm from the stored schedule. Returns its time or -1. */
    public static long armNextAlarm(Context ctx) {
        JSONObject config = loadConfig(ctx);
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return -1;
        if (config == null) {
            am.cancel(alarmPendingIntent(ctx, -1));
            return -1;
        }
        long now = System.currentTimeMillis();
        JSONArray alarms = config.optJSONArray("alarms");
        JSONObject next = null;
        long nextAt = Long.MAX_VALUE;
        if (alarms != null) {
            for (int i = 0; i < alarms.length(); i++) {
                JSONObject a = alarms.optJSONObject(i);
                if (a == null) continue;
                long at = a.optLong("at", 0);
                if (at > now + 1000 && at < nextAt) {
                    nextAt = at;
                    next = a;
                }
            }
        }
        if (next == null) {
            am.cancel(alarmPendingIntent(ctx, -1));
            return -1;
        }
        PendingIntent pi = alarmPendingIntent(ctx, next.optInt("id", 0));
        try {
            if (exactAlarmsAllowed(ctx)) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nextAt, pi);
            } else {
                // setAlarmClock is exact and exempt from SCHEDULE_EXACT_ALARM,
                // unlike setAndAllowWhileIdle which Android may delay by a lot.
                AlarmManager.AlarmClockInfo info = new AlarmManager.AlarmClockInfo(
                    nextAt, openAppIntent(ctx, "prayer", 7101));
                am.setAlarmClock(info, pi);
            }
            clearError(ctx);
        } catch (Exception e) {
            recordError(ctx, "armNextAlarm", e);
            try {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, nextAt, pi);
            } catch (Exception e2) {
                recordError(ctx, "armNextAlarmFallback", e2);
            }
        }
        return nextAt;
    }

    public static JSONObject findAlarm(Context ctx, int alarmId) {
        JSONObject config = loadConfig(ctx);
        if (config == null) return null;
        JSONArray alarms = config.optJSONArray("alarms");
        if (alarms == null) return null;
        for (int i = 0; i < alarms.length(); i++) {
            JSONObject a = alarms.optJSONObject(i);
            if (a != null && a.optInt("id", -1) == alarmId) return a;
        }
        return null;
    }

    public static PendingIntent openAppIntent(Context ctx, String route, int requestCode) {
        Intent intent = new Intent(ctx, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (route != null) intent.putExtra("wird_route", route);
        return PendingIntent.getActivity(
            ctx, requestCode, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static NotificationCompat.Builder baseBuilder(Context ctx, String channelId, String route, int requestCode) {
        return new NotificationCompat.Builder(ctx, channelId)
            .setSmallIcon(R.drawable.ic_stat_wird)
            .setColor(0xFFB65D7A)
            .setContentIntent(openAppIntent(ctx, route, requestCode))
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC);
    }

    public static boolean postNotification(Context ctx, int id, String channelId,
                                        String title, String body, String route, boolean highPriority) {
        if (!notificationsGranted(ctx)) {
            recordError(ctx, "postNotification", new SecurityException("POST_NOTIFICATIONS not granted"));
            return false;
        }
        ensureChannels(ctx);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return false;
        if (!nm.areNotificationsEnabled()) {
            recordError(ctx, "postNotification", new SecurityException("Notifications disabled for app"));
            return false;
        }
        Notification n = baseBuilder(ctx, channelId, route, id)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setPriority(highPriority ? NotificationCompat.PRIORITY_HIGH : NotificationCompat.PRIORITY_DEFAULT)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .build();
        try {
            nm.notify(id, n);
            clearError(ctx);
            return true;
        } catch (Exception e) {
            recordError(ctx, "postNotification", e);
            return false;
        }
    }


    private static int pinnedIconRes(String icon) {
        if ("moon".equals(icon)) return R.drawable.ic_pinned_moon;
        if ("spark".equals(icon)) return R.drawable.ic_pinned_spark;
        return R.drawable.ic_pinned_sun;
    }

    /**
     * Compact plum prayer-card views for the pinned notification:
     * collapsed ~76dp (name, time, city, live countdown) and an expanded
     * card mirroring the in-app prayer card with all five prayer chips.
     * Returns {compact, expanded} or null to fall back to the standard look.
     */
    private static RemoteViews[] buildPinnedViews(Context ctx, JSONObject current) {
        try {
            String name = current.optString("name", "الصلاة القادمة");
            String timeText = current.optString("timeText", "");
            String city = current.optString("city", "");
            long at = current.optLong("at", System.currentTimeMillis());
            // Chronometer base is in SystemClock.elapsedRealtime() time, NOT
            // epoch millis: passing `at` directly made the countdown show
            // ~499171 hours. Convert: base = elapsedRealtime + remaining.
            long remainingMs = Math.max(0L, at - System.currentTimeMillis());
            long chronoBase = SystemClock.elapsedRealtime() + remainingMs;
            int icon = pinnedIconRes(current.optString("icon", "sun"));
            String pkg = ctx.getPackageName();

            RemoteViews compact = new RemoteViews(pkg, R.layout.notification_pinned_compact);
            compact.setImageViewResource(R.id.pinned_icon, icon);
            compact.setTextViewText(R.id.pinned_title, "القادمة: " + name);
            compact.setTextViewText(R.id.pinned_subtitle,
                "الوقت: " + timeText + (city.isEmpty() ? "" : " - " + city));
            compact.setChronometer(R.id.pinned_countdown, chronoBase, null, true);
            compact.setChronometerCountDown(R.id.pinned_countdown, true);

            RemoteViews expanded = new RemoteViews(pkg, R.layout.notification_pinned_expanded);
            expanded.setImageViewResource(R.id.pinned_big_icon, icon);
            expanded.setTextViewText(R.id.pinned_big_name, name);
            expanded.setTextViewText(R.id.pinned_big_time, "الوقت: " + timeText);
            expanded.setTextViewText(R.id.pinned_city, city);
            expanded.setChronometer(R.id.pinned_big_countdown, chronoBase, null, true);
            expanded.setChronometerCountDown(R.id.pinned_big_countdown, true);

            JSONArray day = current.optJSONArray("day");
            String nextKey = current.optString("key", "");
            int[] chipIds = {R.id.pinned_chip0, R.id.pinned_chip1, R.id.pinned_chip2, R.id.pinned_chip3, R.id.pinned_chip4};
            int[] nameIds = {R.id.pinned_chip0_name, R.id.pinned_chip1_name, R.id.pinned_chip2_name, R.id.pinned_chip3_name, R.id.pinned_chip4_name};
            int[] timeIds = {R.id.pinned_chip0_time, R.id.pinned_chip1_time, R.id.pinned_chip2_time, R.id.pinned_chip3_time, R.id.pinned_chip4_time};
            if (day != null) {
                for (int i = 0; i < chipIds.length && i < day.length(); i++) {
                    JSONObject d = day.optJSONObject(i);
                    if (d == null) continue;
                    expanded.setTextViewText(nameIds[i], d.optString("name", ""));
                    expanded.setTextViewText(timeIds[i], d.optString("timeText", ""));
                    boolean active = nextKey.equals(d.optString("key", ""));
                    expanded.setInt(chipIds[i], "setBackgroundResource",
                        active ? R.drawable.wird_chip_active_bg : R.drawable.wird_chip_bg);
                }
            }
            return new RemoteViews[]{compact, expanded};
        } catch (Exception e) {
            return null;
        }
    }

    /** Refreshes (or cancels) the pinned next-prayer notification. */
    public static void refreshPinned(Context ctx) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        JSONObject config = loadConfig(ctx);
        JSONObject pinned = config != null ? config.optJSONObject("pinned") : null;
        if (pinned == null || !pinned.optBoolean("enabled", false) || !notificationsGranted(ctx)) {
            nm.cancel(PINNED_ID);
            return;
        }
        JSONArray states = pinned.optJSONArray("states");
        if (states == null || states.length() == 0) {
            nm.cancel(PINNED_ID);
            return;
        }
        long now = System.currentTimeMillis();
        JSONObject current = null;
        for (int i = 0; i < states.length(); i++) {
            JSONObject s = states.optJSONObject(i);
            if (s == null) continue;
            long at = s.optLong("at", 0);
            if (at > now && (current == null || at < current.optLong("at", Long.MAX_VALUE))) {
                current = s;
            }
        }
        if (current == null) {
            nm.cancel(PINNED_ID);
            return;
        }
        ensureChannels(ctx);
        String name = current.optString("name", "الصلاة القادمة");
        String timeText = current.optString("timeText", "");
        String city = current.optString("city", "");
        long at = current.optLong("at", now);
        String title = "الصلاة القادمة: " + name + (timeText.isEmpty() ? "" : " — " + timeText);
        String body = "المتبقي حتى " + name + (city.isEmpty() ? "" : " في " + city);
        NotificationCompat.Builder builder = baseBuilder(ctx, CH_PINNED, "prayer", PINNED_ID)
            .setContentTitle(title)
            .setContentText(body)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(true)
            .setWhen(at)
            .setUsesChronometer(true)
            .setChronometerCountDown(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setCategory(NotificationCompat.CATEGORY_STATUS);
        RemoteViews[] views = buildPinnedViews(ctx, current);
        if (views != null) {
            builder.setCustomContentView(views[0])
                .setCustomBigContentView(views[1]);
        }
        try {
            nm.notify(PINNED_ID, builder.build());
        } catch (Exception e) {
            recordError(ctx, "refreshPinnedCustom", e);
            // OEM rejected the custom view: fall back to the standard look.
            try {
                Notification fallback = baseBuilder(ctx, CH_PINNED, "prayer", PINNED_ID)
                    .setContentTitle(title)
                    .setContentText(body)
                    .setOngoing(true)
                    .setOnlyAlertOnce(true)
                    .setShowWhen(true)
                    .setWhen(at)
                    .setUsesChronometer(true)
                    .setChronometerCountDown(true)
                    .setPriority(NotificationCompat.PRIORITY_LOW)
                    .setCategory(NotificationCompat.CATEGORY_STATUS)
                    .build();
                nm.notify(PINNED_ID, fallback);
            } catch (Exception ignored) {}
        }
    }

    public static void cancelPinned(Context ctx) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(PINNED_ID);
    }
}
