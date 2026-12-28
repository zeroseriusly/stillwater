package com.stillwater.app;

import android.Manifest;
import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONObject;

@CapacitorPlugin(
    name = "StillwaterNotifications",
    permissions = {
        @Permission(
            alias = "notifications",
            strings = { Manifest.permission.POST_NOTIFICATIONS }
        )
    }
)
public class NotificationPlugin extends Plugin {
    private static final String PREFS_NAME = "stillwater_reminders_prefs";
    private static final String KEY_IDS = "scheduled_ids";

    private PendingIntent buildAlarmIntent(Context context, int id, String title, String body) {
        Intent intent = new Intent(context, ReminderReceiver.class);
        intent.putExtra(ReminderReceiver.EXTRA_ID, id);
        if (title != null) intent.putExtra(ReminderReceiver.EXTRA_TITLE, title);
        if (body != null) intent.putExtra(ReminderReceiver.EXTRA_BODY, body);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(context, id, intent, flags);
    }

    private void cancelStoredAlarms(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        Set<String> stored = prefs.getStringSet(KEY_IDS, new HashSet<>());
        AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarmManager != null && stored != null) {
            for (String rawId : stored) {
                try {
                    int id = Integer.parseInt(rawId);
                    PendingIntent pi = buildAlarmIntent(context, id, null, null);
                    alarmManager.cancel(pi);
                } catch (NumberFormatException ignored) {
                    // Ignore malformed stored id
                }
            }
        }
        prefs.edit().remove(KEY_IDS).apply();
    }

    @PluginMethod
    public void checkPermission(PluginCall call) {
        boolean granted;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            granted = getPermissionState("notifications") == PermissionState.GRANTED;
        } else {
            granted = NotificationManagerCompat.from(getContext()).areNotificationsEnabled();
        }
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (getPermissionState("notifications") == PermissionState.GRANTED) {
                JSObject ret = new JSObject();
                ret.put("granted", true);
                call.resolve(ret);
                return;
            }
            requestPermissionForAlias("notifications", call, "notificationsPermCallback");
        } else {
            boolean granted = NotificationManagerCompat.from(getContext()).areNotificationsEnabled();
            JSObject ret = new JSObject();
            ret.put("granted", granted);
            call.resolve(ret);
        }
    }

    @PermissionCallback
    private void notificationsPermCallback(PluginCall call) {
        boolean granted = getPermissionState("notifications") == PermissionState.GRANTED;
        JSObject ret = new JSObject();
        ret.put("granted", granted);
        call.resolve(ret);
    }

    @PluginMethod
    public void scheduleReminders(PluginCall call) {
        Context context = getContext();
        ReminderReceiver.ensureChannel(context);
        cancelStoredAlarms(context);

        JSArray items = call.getArray("items");
        int scheduled = 0;
        if (items != null) {
            AlarmManager alarmManager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
            Set<String> newIds = new HashSet<>();
            long now = System.currentTimeMillis();

            if (alarmManager != null) {
                for (int i = 0; i < items.length(); i++) {
                    try {
                        JSONObject item = items.getJSONObject(i);
                        int id = item.optInt("id", 1001 + i);
                        String title = item.optString("title", "Stillwater");
                        String body = item.optString("body", "");
                        long triggerAt = item.optLong("triggerAtMillis", 0L);

                        if (triggerAt <= now) continue;

                        PendingIntent pi = buildAlarmIntent(context, id, title, body);
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                        } else {
                            alarmManager.set(AlarmManager.RTC_WAKEUP, triggerAt, pi);
                        }
                        newIds.add(String.valueOf(id));
                        scheduled++;
                    } catch (Exception ignored) {
                        // Skip malformed reminder item
                    }
                }
            }

            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit().putStringSet(KEY_IDS, newIds).apply();
        }

        JSObject ret = new JSObject();
        ret.put("scheduled", scheduled);
        call.resolve(ret);
    }

    @PluginMethod
    public void cancelAll(PluginCall call) {
        cancelStoredAlarms(getContext());
        JSObject ret = new JSObject();
        ret.put("cancelled", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void sendTestNotification(PluginCall call) {
        String title = call.getString("title", "Stillwater · Test reminder");
        String body = call.getString(
            "body",
            "Calm reminders are working. Just one small step at a time."
        );
        ReminderReceiver.showNotification(getContext(), 9999, title, body);
        JSObject ret = new JSObject();
        ret.put("sent", true);
        call.resolve(ret);
    }
}
