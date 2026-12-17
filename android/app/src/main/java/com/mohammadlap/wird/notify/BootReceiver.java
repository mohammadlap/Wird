package com.mohammadlap.wird.notify;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Re-arms the alarm chain after reboot, clock/timezone changes and app updates. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            NotifyStore.ensureChannels(context);
            NotifyStore.refreshPinned(context);
            NotifyStore.armNextAlarm(context);
        } catch (Exception ignored) {}
    }
}
