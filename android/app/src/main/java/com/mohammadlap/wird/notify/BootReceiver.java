package com.mohammadlap.wird.notify;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Re-arms the alarm chain after reboot, clock/timezone changes and app
 * updates, and refreshes the pinned notification, the follow-up snooze
 * and the home-screen widget. Each step is isolated so one failure
 * cannot prevent the others.
 */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            NotifyStore.ensureChannels(context);
        } catch (Exception ignored) {}
        try {
            NotifyStore.refreshPinned(context);
        } catch (Exception ignored) {}
        try {
            NotifyStore.armNextAlarm(context);
        } catch (Exception ignored) {}
        try {
            NotifyStore.rescheduleFollowUpSnooze(context);
        } catch (Exception ignored) {}
        try {
            NotifyStore.updateWidget(context);
        } catch (Exception ignored) {}
    }
}
