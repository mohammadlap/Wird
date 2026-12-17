package com.mohammadlap.wird;

import android.content.Intent;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;
import com.mohammadlap.wird.notify.NotifyStore;
import com.mohammadlap.wird.notify.WirdNotifyPlugin;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(WirdNotifyPlugin.class);
        super.onCreate(savedInstanceState);
        handleRouteIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleRouteIntent(intent);
    }

    private void handleRouteIntent(Intent intent) {
        if (intent == null) return;
        String route = intent.getStringExtra("wird_route");
        if (route != null && !route.isEmpty()) {
            NotifyStore.savePendingRoute(this, route);
        }
    }
}
