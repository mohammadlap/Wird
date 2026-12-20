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
import android.media.MediaMetadataRetriever;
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

    // Adhan audio download / playback diagnostics.
    public static final String KEY_ADHAN_AUDIO_URL = "adhan_audio_url";
    public static final String KEY_ADHAN_AUDIO_STATE = "adhan_audio_state"; // ready|downloading|failed|bundled
    public static final String KEY_ADHAN_AUDIO_ERROR = "adhan_audio_error";
    public static final String KEY_ADHAN_AUDIO_VALID_SIG = "adhan_audio_valid_sig";
    public static final String KEY_ADHAN_AUDIO_VALID = "adhan_audio_valid";
    public static final String KEY_LAST_ADHAN_AT = "last_adhan_at";
    public static final String KEY_LAST_ADHAN_OK = "last_adhan_ok";
    public static final String KEY_LAST_ADHAN_SOURCE = "last_adhan_source"; // downloaded|bundled|channel
    public static final String KEY_LAST_ADHAN_ERROR = "last_adhan_error";
    // Test-adhan confirmation written by AdhanService once playback really starts.
    public static final String KEY_ADHAN_TEST_TOKEN = "adhan_test_token";
    public static final String KEY_ADHAN_TEST_AT = "adhan_test_at";
    public static final String KEY_ADHAN_TEST_PLAYING = "adhan_test_playing";
    public static final String KEY_ADHAN_TEST_SOURCE = "adhan_test_source";
    public static final String KEY_ADHAN_TEST_ERROR = "adhan_test_error";

    // Prayer follow-up ("did you pray?") pending completions + snooze slot.
    public static final String KEY_FOLLOWUP_PENDING = "followup_pending_json";
    public static final String KEY_FOLLOWUP_SNOOZE = "followup_snooze_json";
    public static final int FOLLOWUP_ID = 7400;
    private static final int FOLLOWUP_YES_REQUEST_CODE = 7110;
    private static final int FOLLOWUP_SNOOZE_REQUEST_CODE = 7111;
    private static final int FOLLOWUP_SNOOZE_ALARM_REQUEST_CODE = 7112;
    public static final int DEFAULT_SNOOZE_MINUTES = 30;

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

    /**
     * Integrity check for a downloaded adhan file. Size alone used to accept
     * corrupt/partial downloads (>50KB), which then failed silently in
     * MediaPlayer at prayer time. Require a parseable audio stream with a
     * positive duration, and reject files far smaller than their declared
     * duration/bitrate imply (truncated download with an intact header).
     */
    public static boolean isValidAudioFile(File f) {
        if (f == null || !f.exists() || f.length() <= 50_000) return false;
        MediaMetadataRetriever mmr = new MediaMetadataRetriever();
        try {
            mmr.setDataSource(f.getAbsolutePath());
            String mime = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_MIMETYPE);
            if (mime != null && !mime.startsWith("audio/")) return false;
            long durationMs = parseLong(mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION));
            if (durationMs <= 0) return false;
            long bitrate = parseLong(mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_BITRATE));
            if (bitrate > 0) {
                long expectedBytes = durationMs * bitrate / 8000L;
                if (expectedBytes > 0 && f.length() < expectedBytes / 2) return false;
            }
            return true;
        } catch (Exception e) {
            return false;
        } finally {
            try { mmr.release(); } catch (Exception ignored) {}
        }
    }

    private static long parseLong(String s) {
        if (s == null) return 0;
        try { return Long.parseLong(s.trim()); } catch (Exception e) { return 0; }
    }

    /**
     * True only when the downloaded muezzin file exists AND passes the
     * integrity check. The verdict is cached against length+mtime so status
     * calls do not re-parse the file every time.
     */
    public static boolean adhanAudioReady(Context ctx) {
        File f = adhanAudioFile(ctx);
        if (!f.exists() || f.length() <= 50_000) return false;
        String sig = f.length() + ":" + f.lastModified();
        SharedPreferences p = prefs(ctx);
        if (sig.equals(p.getString(KEY_ADHAN_AUDIO_VALID_SIG, ""))) {
            return p.getBoolean(KEY_ADHAN_AUDIO_VALID, false);
        }
        boolean valid = isValidAudioFile(f);
        p.edit().putString(KEY_ADHAN_AUDIO_VALID_SIG, sig)
            .putBoolean(KEY_ADHAN_AUDIO_VALID, valid).apply();
        return valid;
    }

    public static String adhanAudioState(Context ctx) {
        String state = prefs(ctx).getString(KEY_ADHAN_AUDIO_STATE, "");
        if (state != null && !state.isEmpty()) return state;
        return adhanAudioReady(ctx) ? "ready" : "bundled";
    }

    public static void setAdhanAudioState(Context ctx, String state, String error) {
        SharedPreferences.Editor e = prefs(ctx).edit().putString(KEY_ADHAN_AUDIO_STATE, state);
        if (error != null) e.putString(KEY_ADHAN_AUDIO_ERROR, error);
        e.apply();
    }

    /** Records the outcome of a real (non-test) adhan playback attempt. */
    public static void recordAdhanResult(Context ctx, boolean ok, String source, String error) {
        try {
            prefs(ctx).edit()
                .putLong(KEY_LAST_ADHAN_AT, System.currentTimeMillis())
                .putBoolean(KEY_LAST_ADHAN_OK, ok)
                .putString(KEY_LAST_ADHAN_SOURCE, source == null ? "" : source)
                .putString(KEY_LAST_ADHAN_ERROR, error == null ? "" : error)
                .commit();
        } catch (Exception ignored) {}
    }

    /** Records a test-adhan outcome so the plugin can confirm real playback. */
    public static void recordAdhanTestResult(Context ctx, long token, boolean playing,
                                             String source, String error) {
        try {
            prefs(ctx).edit()
                .putLong(KEY_ADHAN_TEST_TOKEN, token)
                .putLong(KEY_ADHAN_TEST_AT, System.currentTimeMillis())
                .putBoolean(KEY_ADHAN_TEST_PLAYING, playing)
                .putString(KEY_ADHAN_TEST_SOURCE, source == null ? "" : source)
                .putString(KEY_ADHAN_TEST_ERROR, error == null ? "" : error)
                .commit();
        } catch (Exception ignored) {}
    }

    /** Importance of a notification channel, or -1 pre-Oreo / unknown channel. */
    public static int channelImportance(Context ctx, String channelId) {
        if (Build.VERSION.SDK_INT < 26) return -1;
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return -1;
            NotificationChannel ch = nm.getNotificationChannel(channelId);
            return ch == null ? -1 : ch.getImportance();
        } catch (Exception e) {
            return -1;
        }
    }

    /** Whether the user left a sound on this channel (false if muted/none). */
    public static boolean channelSoundEnabled(Context ctx, String channelId) {
        if (Build.VERSION.SDK_INT < 26) return true;
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return false;
            NotificationChannel ch = nm.getNotificationChannel(channelId);
            return ch != null && ch.getSound() != null
                && ch.getImportance() != NotificationManager.IMPORTANCE_NONE;
        } catch (Exception e) {
            return false;
        }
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

    // ------------------------------------------------------------------
    // Prayer follow-up: interactive "did you pray X?" notification.
    // A "yes" only records a pending completion in prefs; the web layer
    // consumes it via the plugin and writes the real tracker data. A
    // "remind me later" snoozes through its own single alarm slot that is
    // independent of the main alarm chain and of the pinned notification.
    // ------------------------------------------------------------------

    public static int followUpSnoozeMinutes(Context ctx) {
        try {
            JSONObject config = loadConfig(ctx);
            JSONObject followUp = config != null ? config.optJSONObject("followUp") : null;
            int minutes = followUp != null
                ? followUp.optInt("snoozeMinutes", DEFAULT_SNOOZE_MINUTES)
                : DEFAULT_SNOOZE_MINUTES;
            return Math.max(1, Math.min(240, minutes));
        } catch (Exception e) {
            return DEFAULT_SNOOZE_MINUTES;
        }
    }

    private static PendingIntent followUpActionIntent(Context ctx, String action, int requestCode,
                                                      String title, String body, String route,
                                                      String prayerKey, String dateKey,
                                                      int notificationId, int snoozeMinutes) {
        Intent intent = new Intent(ctx, FollowUpReceiver.class);
        intent.setAction(action);
        // Distinct data per prayer so PendingIntent identity (which ignores
        // extras) never mixes up two different follow-ups.
        intent.setData(Uri.parse("wird://followup/" + action + "/"
            + Uri.encode(prayerKey == null ? "" : prayerKey) + "/"
            + Uri.encode(dateKey == null ? "" : dateKey)));
        intent.putExtra("title", title);
        intent.putExtra("body", body);
        intent.putExtra("route", route);
        intent.putExtra("prayerKey", prayerKey);
        intent.putExtra("dateKey", dateKey);
        intent.putExtra("notificationId", notificationId);
        intent.putExtra("snoozeMinutes", snoozeMinutes);
        return PendingIntent.getBroadcast(ctx, requestCode, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Posts the interactive follow-up question. Body tap opens the tracker. */
    public static boolean postFollowUpNotification(Context ctx, String title, String body,
                                                   String route, String prayerKey, String dateKey,
                                                   int notificationId, int snoozeMinutes) {
        if (!notificationsGranted(ctx)) {
            recordError(ctx, "postFollowUp", new SecurityException("POST_NOTIFICATIONS not granted"));
            return false;
        }
        ensureChannels(ctx);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || !nm.areNotificationsEnabled()) {
            recordError(ctx, "postFollowUp", new SecurityException("Notifications disabled for app"));
            return false;
        }
        String safeTitle = (title == null || title.isEmpty()) ? "هل صليت؟" : title;
        String safeBody = body == null ? "" : body;
        String safeRoute = (route == null || route.isEmpty()) ? "tracker" : route;
        int id = notificationId > 0 ? notificationId : FOLLOWUP_ID;
        // Never collide with the pinned/adhan/test notifications: answering
        // or snoozing must not cancel them.
        if (id == PINNED_ID || id == ADHAN_SERVICE_ID || id == TEST_ID) id = FOLLOWUP_ID;
        int snooze = snoozeMinutes > 0 ? Math.max(1, Math.min(240, snoozeMinutes))
                                       : followUpSnoozeMinutes(ctx);
        Notification n = baseBuilder(ctx, CH_PRAYER, safeRoute, id)
            .setContentTitle(safeTitle)
            .setContentText(safeBody)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(safeBody))
            .setAutoCancel(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .addAction(0, "نعم، صليت", followUpActionIntent(ctx, FollowUpReceiver.ACTION_YES,
                FOLLOWUP_YES_REQUEST_CODE, safeTitle, safeBody, safeRoute,
                prayerKey, dateKey, id, snooze))
            .addAction(0, "ذكّرني لاحقًا", followUpActionIntent(ctx, FollowUpReceiver.ACTION_SNOOZE,
                FOLLOWUP_SNOOZE_REQUEST_CODE, safeTitle, safeBody, safeRoute,
                prayerKey, dateKey, id, snooze))
            .build();
        try {
            nm.notify(id, n);
            return true;
        } catch (Exception e) {
            recordError(ctx, "postFollowUp", e);
            return false;
        }
    }

    /** Saves a pending completion {prayerKey,dateKey,at}, de-duplicated. */
    public static synchronized void addFollowUpCompletion(Context ctx, String prayerKey, String dateKey) {
        try {
            JSONArray pending = loadFollowUpPending(ctx);
            for (int i = 0; i < pending.length(); i++) {
                JSONObject item = pending.optJSONObject(i);
                if (item != null
                        && safeEquals(item.optString("prayerKey", ""), prayerKey)
                        && safeEquals(item.optString("dateKey", ""), dateKey)) {
                    return; // already recorded
                }
            }
            JSONObject item = new JSONObject();
            item.put("prayerKey", prayerKey == null ? "" : prayerKey);
            item.put("dateKey", dateKey == null ? "" : dateKey);
            item.put("at", System.currentTimeMillis());
            pending.put(item);
            while (pending.length() > 100) pending.remove(0);
            prefs(ctx).edit().putString(KEY_FOLLOWUP_PENDING, pending.toString()).commit();
        } catch (Exception e) {
            recordError(ctx, "addFollowUpCompletion", e);
        }
    }

    private static boolean safeEquals(String a, String b) {
        return (a == null ? "" : a).equals(b == null ? "" : b);
    }

    private static JSONArray loadFollowUpPending(Context ctx) {
        try {
            String raw = prefs(ctx).getString(KEY_FOLLOWUP_PENDING, null);
            if (raw == null || raw.isEmpty()) return new JSONArray();
            return new JSONArray(raw);
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    public static synchronized int followUpPendingCount(Context ctx) {
        return loadFollowUpPending(ctx).length();
    }

    /** Returns pending completions and clears them atomically. */
    public static synchronized JSONArray consumeFollowUpCompletions(Context ctx) {
        JSONArray pending = loadFollowUpPending(ctx);
        prefs(ctx).edit().remove(KEY_FOLLOWUP_PENDING).commit();
        return pending;
    }

    private static PendingIntent followUpSnoozeAlarmIntent(Context ctx, JSONObject snooze) {
        Intent intent = new Intent(ctx, FollowUpReceiver.class);
        intent.setAction(FollowUpReceiver.ACTION_SNOOZE_FIRE);
        intent.setData(Uri.parse("wird://followup/snooze-fire"));
        if (snooze != null) {
            intent.putExtra("title", snooze.optString("title", ""));
            intent.putExtra("body", snooze.optString("body", ""));
            intent.putExtra("route", snooze.optString("route", "tracker"));
            intent.putExtra("prayerKey", snooze.optString("prayerKey", ""));
            intent.putExtra("dateKey", snooze.optString("dateKey", ""));
            intent.putExtra("notificationId", snooze.optInt("notificationId", FOLLOWUP_ID));
            intent.putExtra("snoozeMinutes", snooze.optInt("snoozeMinutes", DEFAULT_SNOOZE_MINUTES));
        }
        return PendingIntent.getBroadcast(ctx, FOLLOWUP_SNOOZE_ALARM_REQUEST_CODE, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void armFollowUpSnoozeAlarm(Context ctx, JSONObject snooze) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null || snooze == null) return;
        long at = snooze.optLong("at", 0);
        if (at <= 0) return;
        PendingIntent pi = followUpSnoozeAlarmIntent(ctx, snooze);
        try {
            if (exactAlarmsAllowed(ctx)) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            } else {
                AlarmManager.AlarmClockInfo info = new AlarmManager.AlarmClockInfo(
                    at, openAppIntent(ctx, "tracker", 7113));
                am.setAlarmClock(info, pi);
            }
        } catch (Exception e) {
            recordError(ctx, "armFollowUpSnooze", e);
            try {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
            } catch (Exception e2) {
                recordError(ctx, "armFollowUpSnoozeFallback", e2);
            }
        }
    }

    /**
     * Persists and arms the single follow-up snooze. The saved copy lets the
     * snooze survive process death and be re-armed after reboot/time changes.
     */
    public static void scheduleFollowUpSnooze(Context ctx, String title, String body, String route,
                                              String prayerKey, String dateKey,
                                              int notificationId, int snoozeMinutes) {
        int snooze = snoozeMinutes > 0 ? Math.max(1, Math.min(240, snoozeMinutes))
                                       : followUpSnoozeMinutes(ctx);
        try {
            JSONObject saved = new JSONObject();
            saved.put("at", System.currentTimeMillis() + snooze * 60_000L);
            saved.put("title", title == null ? "" : title);
            saved.put("body", body == null ? "" : body);
            saved.put("route", (route == null || route.isEmpty()) ? "tracker" : route);
            saved.put("prayerKey", prayerKey == null ? "" : prayerKey);
            saved.put("dateKey", dateKey == null ? "" : dateKey);
            saved.put("notificationId", notificationId > 0 ? notificationId : FOLLOWUP_ID);
            saved.put("snoozeMinutes", snooze);
            prefs(ctx).edit().putString(KEY_FOLLOWUP_SNOOZE, saved.toString()).commit();
            armFollowUpSnoozeAlarm(ctx, saved);
        } catch (Exception e) {
            recordError(ctx, "scheduleFollowUpSnooze", e);
        }
    }

    public static JSONObject loadFollowUpSnooze(Context ctx) {
        try {
            String raw = prefs(ctx).getString(KEY_FOLLOWUP_SNOOZE, null);
            return (raw == null || raw.isEmpty()) ? null : new JSONObject(raw);
        } catch (Exception e) {
            return null;
        }
    }

    public static void clearFollowUpSnooze(Context ctx) {
        try {
            prefs(ctx).edit().remove(KEY_FOLLOWUP_SNOOZE).commit();
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (am != null) am.cancel(followUpSnoozeAlarmIntent(ctx, null));
        } catch (Exception ignored) {}
    }

    /** Cancels a pending snooze only if it is for the same prayer/day. */
    public static void clearFollowUpSnoozeIfMatches(Context ctx, String prayerKey, String dateKey) {
        JSONObject saved = loadFollowUpSnooze(ctx);
        if (saved != null
                && safeEquals(saved.optString("prayerKey", ""), prayerKey)
                && safeEquals(saved.optString("dateKey", ""), dateKey)) {
            clearFollowUpSnooze(ctx);
        }
    }

    /**
     * Re-arms a saved snooze after reboot/time change/sync. If it came due
     * while the device was off (within 12h), show it now; older ones drop.
     */
    public static void rescheduleFollowUpSnooze(Context ctx) {
        JSONObject saved = loadFollowUpSnooze(ctx);
        if (saved == null) return;
        long at = saved.optLong("at", 0);
        long now = System.currentTimeMillis();
        if (at > now) {
            armFollowUpSnoozeAlarm(ctx, saved);
        } else if (at > 0 && now - at <= 12L * 60 * 60 * 1000) {
            clearFollowUpSnooze(ctx);
            postFollowUpNotification(ctx,
                saved.optString("title", ""), saved.optString("body", ""),
                saved.optString("route", "tracker"),
                saved.optString("prayerKey", ""), saved.optString("dateKey", ""),
                saved.optInt("notificationId", FOLLOWUP_ID),
                saved.optInt("snoozeMinutes", DEFAULT_SNOOZE_MINUTES));
        } else {
            clearFollowUpSnooze(ctx);
        }
    }

    /** Refreshes every placed home-screen widget from the last saved config. */
    public static void updateWidget(Context ctx) {
        try {
            WirdWidgetProvider.updateAll(ctx);
        } catch (Exception ignored) {}
    }

    public static void cancelPinned(Context ctx) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(PINNED_ID);
    }
}
