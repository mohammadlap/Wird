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
 * muezzin file downloaded onto the device when available, otherwise the
 * bundled gentle tone.
 */
public class AdhanService extends Service {
    public static final String ACTION_STOP = "com.mohammadlap.wird.STOP_ADHAN";

    private MediaPlayer player;
    private PowerManager.WakeLock wakeLock;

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
        if (title == null) title = "حان الآن موعد الصلاة";
        if (body == null) body = "تقبّل الله طاعتكم";

        NotifyStore.ensureChannels(this);

        Intent stopIntent = new Intent(this, AdhanService.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getService(
            this, 7201, stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Notification notification = new NotificationCompat.Builder(this, NotifyStore.CH_PRAYER_SILENT)
            .setSmallIcon(R.drawable.ic_stat_wird)
            .setColor(0xFFB65D7A)
            .setContentTitle(title)
            .setContentText(body)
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
            // notification carrying the bundled tone.
            NotifyStore.postNotification(this, NotifyStore.ADHAN_SERVICE_ID,
                NotifyStore.CH_ADHAN, title, body, "prayer", true);
            stopSelf();
            return START_NOT_STICKY;
        }

        playAudio();
        return START_NOT_STICKY;
    }

    private void playAudio() {
        stopPlayback();
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "wird:adhan");
                wakeLock.acquire(10 * 60 * 1000L);
            }
        } catch (Exception ignored) {}

        float volume = 0.85f;
        try {
            org.json.JSONObject config = NotifyStore.loadConfig(this);
            if (config != null) volume = (float) config.optDouble("adhanVolume", 0.85);
        } catch (Exception ignored) {}
        volume = Math.max(0f, Math.min(1f, volume));

        try {
            player = new MediaPlayer();
            player.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build());
            File file = NotifyStore.adhanAudioFile(this);
            if (NotifyStore.adhanAudioReady(this)) {
                player.setDataSource(file.getAbsolutePath());
            } else {
                Uri tone = Uri.parse("android.resource://" + getPackageName() + "/" + R.raw.wird_adhan_tone);
                player.setDataSource(this, tone);
            }
            player.setVolume(volume, volume);
            player.setOnCompletionListener(mp -> {
                stopPlayback();
                stopSelf();
            });
            player.setOnErrorListener((mp, what, extra) -> {
                stopPlayback();
                stopSelf();
                return true;
            });
            player.prepare();
            player.start();
        } catch (Exception e) {
            stopPlayback();
            stopSelf();
        }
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
