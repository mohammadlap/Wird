package com.mohammadlap.wird.notify;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import org.json.JSONObject;

/**
 * Handles the interactive prayer follow-up actions without opening the app:
 * "نعم، صليت" records a pending completion for the web layer to consume,
 * "ذكّرني لاحقًا" snoozes the same question through its own alarm slot.
 * Exported=false in the manifest; notification PendingIntents still reach it
 * because they are sent with this app's identity.
 */
public class FollowUpReceiver extends BroadcastReceiver {
    public static final String ACTION_YES = "com.mohammadlap.wird.FOLLOWUP_YES";
    public static final String ACTION_SNOOZE = "com.mohammadlap.wird.FOLLOWUP_SNOOZE";
    public static final String ACTION_SNOOZE_FIRE = "com.mohammadlap.wird.FOLLOWUP_SNOOZE_FIRE";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        String action = intent.getAction();
        try {
            if (ACTION_YES.equals(action)) {
                String prayerKey = intent.getStringExtra("prayerKey");
                String dateKey = intent.getStringExtra("dateKey");
                NotifyStore.addFollowUpCompletion(context, prayerKey, dateKey);
                NotifyStore.clearFollowUpSnoozeIfMatches(context, prayerKey, dateKey);
                cancelNotification(context, intent.getIntExtra("notificationId", NotifyStore.FOLLOWUP_ID));
            } else if (ACTION_SNOOZE.equals(action)) {
                cancelNotification(context, intent.getIntExtra("notificationId", NotifyStore.FOLLOWUP_ID));
                NotifyStore.scheduleFollowUpSnooze(context,
                    intent.getStringExtra("title"),
                    intent.getStringExtra("body"),
                    intent.getStringExtra("route"),
                    intent.getStringExtra("prayerKey"),
                    intent.getStringExtra("dateKey"),
                    intent.getIntExtra("notificationId", NotifyStore.FOLLOWUP_ID),
                    intent.getIntExtra("snoozeMinutes", 0));
            } else if (ACTION_SNOOZE_FIRE.equals(action)) {
                // Prefer the persisted copy (survives process death); intent
                // extras are the fallback if prefs were cleared meanwhile.
                JSONObject saved = NotifyStore.loadFollowUpSnooze(context);
                NotifyStore.clearFollowUpSnooze(context);
                if (saved != null) {
                    NotifyStore.postFollowUpNotification(context,
                        saved.optString("title", ""),
                        saved.optString("body", ""),
                        saved.optString("route", "tracker"),
                        saved.optString("prayerKey", ""),
                        saved.optString("dateKey", ""),
                        saved.optInt("notificationId", NotifyStore.FOLLOWUP_ID),
                        saved.optInt("snoozeMinutes", NotifyStore.DEFAULT_SNOOZE_MINUTES));
                } else {
                    NotifyStore.postFollowUpNotification(context,
                        intent.getStringExtra("title"),
                        intent.getStringExtra("body"),
                        intent.getStringExtra("route"),
                        intent.getStringExtra("prayerKey"),
                        intent.getStringExtra("dateKey"),
                        intent.getIntExtra("notificationId", NotifyStore.FOLLOWUP_ID),
                        intent.getIntExtra("snoozeMinutes", 0));
                }
            }
        } catch (Exception e) {
            NotifyStore.recordError(context, "followUpReceiver", e);
        }
    }

    private void cancelNotification(Context context, int notificationId) {
        try {
            NotificationManager nm = (NotificationManager)
                context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(notificationId > 0 ? notificationId : NotifyStore.FOLLOWUP_ID);
        } catch (Exception ignored) {}
    }
}
