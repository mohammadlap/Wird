package com.mohammadlap.wird.notify;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.view.View;
import android.widget.RemoteViews;

import com.mohammadlap.wird.R;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Independent home-screen widget: next prayer with a live countdown and
 * a dhikr/hadith line. It reads the last config the web layer synced
 * (config.widget, falling back to config.pinned.states), so it works
 * fully offline and never invents prayer times: with no data, or once
 * the synced states run out, it invites the user to open the app.
 * Refreshes are pushed by syncSchedule, every alarm, boot/time changes
 * and onUpdate; updatePeriodMillis is 0 to save battery.
 */
public class WirdWidgetProvider extends AppWidgetProvider {

    private static final String TAG = "WirdWidget";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            try {
                appWidgetManager.updateAppWidget(id, buildViews(context));
            } catch (Exception e) {
                Log.e(TAG, "Failed updating widget id=" + id, e);
                try {
                    appWidgetManager.updateAppWidget(id, buildFallbackViews(context));
                } catch (Exception ignored) {}
            }
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager appWidgetManager,
                                          int appWidgetId, Bundle newOptions) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions);
        try {
            appWidgetManager.updateAppWidget(appWidgetId, buildViews(context));
        } catch (Exception e) {
            Log.e(TAG, "Failed resizing widget id=" + appWidgetId, e);
        }
    }

    public static void updateAll(Context context) {
        try {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            if (manager == null) return;
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, WirdWidgetProvider.class));
            if (ids == null || ids.length == 0) return;
            RemoteViews views = buildViews(context);
            for (int id : ids) {
                try {
                    manager.updateAppWidget(id, views);
                } catch (Exception e) {
                    Log.e(TAG, "Failed updating widget id=" + id, e);
                }
            }
        } catch (Exception e) {
            Log.e(TAG, "updateAll failed", e);
        }
    }

    private static RemoteViews buildFallbackViews(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_wird);
        views.setTextViewText(R.id.widget_label, "وِرد");
        views.setTextViewText(R.id.widget_name, "مواقيت الصلاة والذكر");
        views.setViewVisibility(R.id.widget_city, View.GONE);
        views.setViewVisibility(R.id.widget_countdown_box, View.GONE);
        views.setViewVisibility(R.id.widget_day, View.GONE);
        views.setTextViewText(R.id.widget_dhikr, "افتح تطبيق وِرد لتحديث مواقيت الصلاة");
        views.setViewVisibility(R.id.widget_dhikr_source, View.GONE);
        views.setOnClickPendingIntent(R.id.widget_root,
            NotifyStore.openAppIntent(context, "home", 7120));
        return views;
    }

    public static int widgetCount(Context context) {
        try {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            if (manager == null) return 0;
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, WirdWidgetProvider.class));
            return ids == null ? 0 : ids.length;
        } catch (Exception e) {
            return 0;
        }
    }

    public static boolean pinSupported(Context context) {
        if (android.os.Build.VERSION.SDK_INT < 26) return false;
        try {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            return manager != null && manager.isRequestPinAppWidgetSupported();
        } catch (Exception e) {
            return false;
        }
    }

    private static int iconRes(String icon) {
        if ("moon".equals(icon)) return R.drawable.ic_pinned_moon;
        if ("spark".equals(icon)) return R.drawable.ic_pinned_spark;
        return R.drawable.ic_pinned_sun;
    }

    static RemoteViews buildViews(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_wird);
        JSONObject config = NotifyStore.loadConfig(context);
        JSONObject widget = config != null ? config.optJSONObject("widget") : null;

        JSONArray states = widget != null ? widget.optJSONArray("states") : null;
        if ((states == null || states.length() == 0) && config != null) {
            // Tolerate configs from before config.widget existed.
            JSONObject pinned = config.optJSONObject("pinned");
            if (pinned != null) states = pinned.optJSONArray("states");
        }
        JSONObject dhikr = widget != null ? widget.optJSONObject("dhikr") : null;
        String dhikrText = dhikr != null ? dhikr.optString("text", "") : "";
        String dhikrSource = dhikr != null ? dhikr.optString("source", "") : "";

        long now = System.currentTimeMillis();
        JSONObject next = null;
        boolean hadStates = states != null && states.length() > 0;
        if (states != null) {
            for (int i = 0; i < states.length(); i++) {
                JSONObject s = states.optJSONObject(i);
                if (s == null) continue;
                long at = s.optLong("at", 0);
                if (at > now && (next == null || at < next.optLong("at", Long.MAX_VALUE))) {
                    next = s;
                }
            }
        }

        if (next != null) {
            String name = next.optString("name", "");
            if (name.isEmpty()) name = next.optString("shortName", "الصلاة القادمة");
            String timeText = next.optString("timeText", "");
            String city = next.optString("city", "");
            if (city.isEmpty() && widget != null) city = widget.optString("city", "");
            long at = next.optLong("at", now);
            // Chronometer base is elapsedRealtime-based, not epoch millis.
            long chronoBase = SystemClock.elapsedRealtime() + Math.max(0L, at - now);

            views.setImageViewResource(R.id.widget_icon, iconRes(next.optString("icon", "sun")));
            views.setTextViewText(R.id.widget_label, "الصلاة القادمة");
            views.setTextViewText(R.id.widget_name,
                name + (timeText.isEmpty() ? "" : "  •  " + timeText));
            views.setTextViewText(R.id.widget_city, city);
            views.setViewVisibility(R.id.widget_city, city.isEmpty() ? View.GONE : View.VISIBLE);
            views.setViewVisibility(R.id.widget_countdown_box, View.VISIBLE);
            views.setChronometer(R.id.widget_countdown, chronoBase, null, true);
            views.setChronometerCountDown(R.id.widget_countdown, true);
            setDayLine(views, next);
            views.setOnClickPendingIntent(R.id.widget_root,
                NotifyStore.openAppIntent(context, "prayer", 7120));
        } else {
            // No usable times: never show a wrong countdown or fake times.
            views.setImageViewResource(R.id.widget_icon, R.drawable.ic_pinned_moon);
            views.setTextViewText(R.id.widget_label, "وِرد");
            views.setTextViewText(R.id.widget_name,
                hadStates ? "حان وقت تحديث المواقيت" : "مواقيت الصلاة والذكر");
            views.setTextViewText(R.id.widget_city, "افتح التطبيق لتحديث مواقيت الصلاة");
            views.setViewVisibility(R.id.widget_city, View.VISIBLE);
            views.setViewVisibility(R.id.widget_countdown_box, View.GONE);
            views.setViewVisibility(R.id.widget_day, View.GONE);
            views.setOnClickPendingIntent(R.id.widget_root,
                NotifyStore.openAppIntent(context, "home", 7120));
        }

        if (!dhikrText.isEmpty()) {
            views.setTextViewText(R.id.widget_dhikr, dhikrText);
            views.setTextViewText(R.id.widget_dhikr_source, dhikrSource);
            views.setViewVisibility(R.id.widget_dhikr_source,
                dhikrSource.isEmpty() ? View.GONE : View.VISIBLE);
        } else {
            views.setTextViewText(R.id.widget_dhikr, "افتح وِرد لبدء يومك بالذكر والصلاة على النبي ﷺ");
            views.setViewVisibility(R.id.widget_dhikr_source, View.GONE);
        }
        views.setOnClickPendingIntent(R.id.widget_dhikr_box,
            NotifyStore.openAppIntent(context, "home", 7121));
        return views;
    }

    /** One compact line with the day's five times, when provided. */
    private static void setDayLine(RemoteViews views, JSONObject state) {
        JSONArray day = state.optJSONArray("day");
        if (day == null || day.length() == 0) {
            views.setViewVisibility(R.id.widget_day, View.GONE);
            return;
        }
        StringBuilder line = new StringBuilder();
        String nextKey = state.optString("key", "");
        for (int i = 0; i < day.length(); i++) {
            JSONObject d = day.optJSONObject(i);
            if (d == null) continue;
            String name = d.optString("name", "");
            String timeText = d.optString("timeText", "");
            if (name.isEmpty() || timeText.isEmpty()) continue;
            if (line.length() > 0) line.append("   ");
            boolean isNext = nextKey.equals(d.optString("key", ""));
            if (isNext) line.append('[');
            line.append(name).append(' ').append(timeText);
            if (isNext) line.append(']');
        }
        if (line.length() == 0) {
            views.setViewVisibility(R.id.widget_day, View.GONE);
            return;
        }
        views.setTextViewText(R.id.widget_day, line.toString());
        views.setViewVisibility(R.id.widget_day, View.VISIBLE);
    }
}
