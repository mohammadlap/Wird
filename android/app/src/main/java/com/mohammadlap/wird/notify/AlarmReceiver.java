package com.mohammadlap.wird.notify;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import androidx.core.content.ContextCompat;

import org.json.JSONObject;

/** Fires one scheduled item, then re-arms the next one in the chain. */
public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        int alarmId = intent != null ? intent.getIntExtra("alarmId", -1) : -1;
        Exception fireError = null;
        try {
            JSONObject alarm = NotifyStore.findAlarm(context, alarmId);
            if (alarm != null) {
                fire(context, alarm);
            }
        } catch (Exception e) {
            fireError = e;
        } finally {
            // Always keep the chain, the pinned notification and the widget
            // alive, each isolated so one failure cannot break the others.
            try {
                NotifyStore.refreshPinned(context);
            } catch (Exception ignored) {}
            try {
                NotifyStore.armNextAlarm(context);
            } catch (Exception ignored) {}
            try {
                NotifyStore.updateWidget(context);
            } catch (Exception ignored) {}
            // Recorded last so armNextAlarm's clearError does not wipe it.
            if (fireError != null) {
                NotifyStore.recordError(context, "alarmFire", fireError);
            }
        }
    }

    private void fire(Context context, JSONObject alarm) {
        String type = alarm.optString("type", "reminder");
        String title = alarm.optString("title", "وِرد");
        String body = alarm.optString("body", "");
        String route = alarm.optString("route", "home");
        String sound = alarm.optString("sound", "default");
        int id = alarm.optInt("id", NotifyStore.TEST_ID);

        if ("pinned".equals(type)) {
            return; // refreshPinned in finally does the work
        }

        if ("followup".equals(type)) {
            int snoozeMinutes = alarm.optInt("snoozeMinutes", 0);
            NotifyStore.postFollowUpNotification(context, title, body,
                route == null || route.isEmpty() || "home".equals(route) ? "tracker" : route,
                alarm.optString("prayerKey", ""),
                alarm.optString("dateKey", ""),
                id, snoozeMinutes);
            return;
        }

        if ("adhan".equals(type) && "adhan".equals(sound)) {
            Intent service = new Intent(context, AdhanService.class);
            service.putExtra("title", title);
            service.putExtra("body", body);
            try {
                ContextCompat.startForegroundService(context, service);
                return;
            } catch (Exception e) {
                // Fall through to a notification with the bundled tone.
                boolean posted = NotifyStore.postNotification(context, id, NotifyStore.CH_ADHAN,
                    title, body, route, true);
                NotifyStore.recordAdhanResult(context, posted, "channel",
                    "foreground start failed: " + e.getClass().getSimpleName()
                        + (posted ? "" : "; channel post failed"));
                return;
            }
        }

        String channel;
        boolean high = false;
        if ("adhan".equals(type) && "chime".equals(sound)) {
            channel = NotifyStore.CH_ADHAN;
            high = true;
        } else if ("none".equals(sound)) {
            channel = NotifyStore.CH_PRAYER_SILENT;
        } else if ("pre".equals(type) || "adhan".equals(type)) {
            channel = NotifyStore.CH_PRAYER;
            high = true;
        } else {
            channel = NotifyStore.CH_REMINDERS;
        }
        NotifyStore.postNotification(context, id, channel, title, body, route, high);
    }
}
