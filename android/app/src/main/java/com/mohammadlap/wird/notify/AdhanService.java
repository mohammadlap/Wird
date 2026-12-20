package com.mohammadlap.wird.notify;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import androidx.core.app.NotificationCompat;

import com.mohammadlap.wird.R;

import java.io.File;

/**
 * Plays the full adhan at prayer time as a media-playback foreground
 * service, with a visible notification and a stop action. Uses the
 * muezzin file downloaded onto the device when available and valid,
 * otherwise the bundled gentle tone. If the downloaded file fails to
 * play, it falls back to the bundled tone automatically instead of
 * stopping silently, and every outcome is recorded in prefs so the
 * web layer can diagnose "the adhan did not sound" reports.
 *
 * Test mode (extra test=true + testToken) writes a confirmation to
 * prefs only once the player is actually playing, so the plugin's
 * testAdhan can report real playback rather than "service started".
 */
public class AdhanService extends Service {
    public static final String ACTION_STOP = "com.mohammadlap.wird.STOP_ADHAN";

    private MediaPlayer player;
    private PowerManager.WakeLock wakeLock;
    private boolean testMode;
    private long testToken;
    private String currentTitle = "حان الآن موعد الصلاة";
    private String currentBody = "تقبّل الله طاعتكم";
    private boolean fellBackToBundled;
    private String downloadedError = "";

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopPlayback();
            stopSelf();
            return START_NOT_STICKY;
        }

        String title = intent != null ? intent.getStringExtra("title") : null;
        String body = intent != null ? intent.getStringExtra("body") : null;
        currentTitle = title != null ? title : "حان الآن موعد الصلاة";
        currentBody = body != null ? body : "تقبّل الله طاعتكم";
        testMode = intent != null && intent.getBooleanExtra("test", false);
        testToken = intent != null ? intent.getLongExtra("testToken", 0L) : 0L;
        fellBackToBundled = false;
        downloadedError = "";

        NotifyStore.ensureChannels(this);

        Intent stopIntent = new Intent(this, AdhanService.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getService(
            this, 7201, stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Notification notification = new NotificationCompat.Builder(this, NotifyStore.CH_PRAYER_SILENT)
            .setSmallIcon(R.drawable.ic_stat_wird)
            .setColor(0xFFB65D7A)
            .setContentTitle(currentTitle)
            .setContentText(currentBody)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(NotifyStore.openAppIntent(this, "prayer", NotifyStore.ADHAN_SERVICE_ID))
            .addAction(0, "إيقاف الأذان", stopPi)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .build();

        try {
            if (Build.VERSION.SDK_INT >= 29) {
                startForeground(NotifyStore.ADHAN_SERVICE_ID, notification,
                    android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(NotifyStore.ADHAN_SERVICE_ID, notification);
            }
        } catch (Exception e) {
            // Foreground start not allowed right now: fall back to a loud
            // notification carrying the bundled tone on the adhan channel.
            boolean posted = NotifyStore.postNotification(this, NotifyStore.ADHAN_SERVICE_ID,
                NotifyStore.CH_ADHAN, currentTitle, currentBody, "prayer", true);
            recordOutcome(posted, "channel",
                "foreground start failed: " + describe(e) + (posted ? "" : "; channel post failed"));
            stopSelf();
            return START_NOT_STICKY;
        }

        playAudio();
        return START_NOT_STICKY;
    }

    private void acquireWakeLock() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "wird:adhan");
                wakeLock.acquire(10 * 60 * 1000L);
            }
        } catch (Exception ignored) {}
    }

    private void playAudio() {
        stopPlayback();
        acquireWakeLock();

        if (NotifyStore.adhanAudioReady(this)) {
            if (tryPlay("downloaded")) return;
            // Downloaded file failed: mark it for re-download on next sync
            // if it no longer passes integrity, then play the bundled tone.
            fellBackToBundled = true;
            if (!NotifyStore.isValidAudioFile(NotifyStore.adhanAudioFile(this))) {
                NotifyStore.setAdhanAudioState(this, "failed",
                    downloadedError.isEmpty() ? "downloaded file invalid" : downloadedError);
            }
        } else if (NotifyStore.adhanAudioFile(this).exists()
                && NotifyStore.adhanAudioFile(this).length() > 50_000) {
            // A file is present but corrupt/partial: say so in diagnostics
            // and flag it so the next sync re-downloads it.
            downloadedError = "downloaded file failed integrity check";
            NotifyStore.setAdhanAudioState(this, "failed", downloadedError);
        }

        if (tryPlay("bundled")) return;

        // Last resort: loud channel notification with the bundled tone.
        boolean posted = NotifyStore.postNotification(this, NotifyStore.ADHAN_SERVICE_ID,
            NotifyStore.CH_ADHAN, currentTitle, currentBody, "prayer", true);
        recordOutcome(posted, "channel",
            (downloadedError.isEmpty() ? "" : downloadedError + "; ")
                + "bundled tone failed" + (posted ? "" : "; channel post failed"));
        stopPlayback();
        stopSelf();
    }

    /**
     * Attempts playback from one source. Returns true only when the player
     * is confirmed playing after start(); records the outcome either way
     * (success here, failure is recorded by the caller's fallback path).
     */
    private boolean tryPlay(String source) {
        float volume = 0.85f;
        try {
            org.json.JSONObject config = NotifyStore.loadConfig(this);
            if (config != null) volume = (float) config.optDouble("adhanVolume", 0.85);
        } catch (Exception ignored) {}
        volume = Math.max(0f, Math.min(1f, volume));

        MediaPlayer mp = null;
        try {
            mp = new MediaPlayer();
            mp.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build());
            if ("downloaded".equals(source)) {
                File file = NotifyStore.adhanAudioFile(this);
                mp.setDataSource(file.getAbsolutePath());
            } else {
                Uri tone = Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.wird_adhan_tone);
                mp.setDataSource(this, tone);
            }
            mp.setVolume(volume, volume);
            mp.setOnCompletionListener(done -> {
                stopPlayback();
                stopSelf();
            });
            mp.setOnErrorListener((errPlayer, what, extra) -> {
                onPlayerError(source, what, extra);
                return true;
            });
            mp.prepare();
            mp.start();
            if (!mp.isPlaying()) {
                throw new IllegalStateException("player not playing after start");
            }
            player = mp;
            recordOutcome(true, source, downloadedError);
            return true;
        } catch (Exception e) {
            if ("downloaded".equals(source)) {
                downloadedError = "downloaded playback failed: " + describe(e);
            }
            try {
                if (mp != null) mp.release();
            } catch (Exception ignored) {}
            if (player == mp) player = null;
            return false;
        }
    }

    /** Mid-playback error: fall back from the downloaded file once. */
    private void onPlayerError(String source, int what, int extra) {
        int positionMs = 0;
        try {
            if (player != null) positionMs = player.getCurrentPosition();
        } catch (Exception ignored) {}
        stopPlayback();
        if ("downloaded".equals(source) && !fellBackToBundled && positionMs < 15_000) {
            fellBackToBundled = true;
            acquireWakeLock();
            downloadedError = "downloaded playback error what=" + what + " extra=" + extra;
            if (!NotifyStore.isValidAudioFile(NotifyStore.adhanAudioFile(this))) {
                NotifyStore.setAdhanAudioState(this, "failed", downloadedError);
            }
            if (tryPlay("bundled")) return;
            boolean posted = NotifyStore.postNotification(this, NotifyStore.ADHAN_SERVICE_ID,
                NotifyStore.CH_ADHAN, currentTitle, currentBody, "prayer", true);
            recordOutcome(posted, "channel", downloadedError + "; bundled tone failed");
            stopSelf();
            return;
        }
        recordOutcome(false, source,
            "playback error what=" + what + " extra=" + extra + " at " + positionMs + "ms");
        stopSelf();
    }

    private void recordOutcome(boolean ok, String source, String error) {
        if (testMode) {
            NotifyStore.recordAdhanTestResult(this, testToken, ok && !"channel".equals(source),
                source, error);
        } else {
            NotifyStore.recordAdhanResult(this, ok, source, error);
        }
    }

    private static String describe(Exception e) {
        return e == null ? "unknown"
            : e.getClass().getSimpleName() + (e.getMessage() != null ? " " + e.getMessage() : "");
    }

    private void stopPlayback() {
        try {
            if (player != null) {
                if (player.isPlaying()) player.stop();
                player.release();
                player = null;
            }
        } catch (Exception ignored) {}
        try {
            if (wakeLock != null && wakeLock.isHeld()) wakeLock.release();
            wakeLock = null;
        } catch (Exception ignored) {}
    }

    @Override
    public void onDestroy() {
        stopPlayback();
        super.onDestroy();
    }
}
