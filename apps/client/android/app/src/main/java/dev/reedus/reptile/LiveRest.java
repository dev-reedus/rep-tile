package dev.reedus.reptile;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.Icon;
import android.os.Build;
import android.os.SystemClock;
import android.util.TypedValue;
import android.widget.RemoteViews;
import androidx.core.app.NotificationCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "LiveRest")
public class LiveRest extends Plugin {
    // Separate from the audible alarm (1001). Android owns the ticks and expiry.
    private static final int ID = 1002;
    private static final String CHANNEL = "rest_countdown_live";
    private static final String LEGACY = "rest_countdown";

    // Android cannot raise an existing channel's importance. Keep the old
    // channel if the user silenced, blocked or otherwise customized it.
    static boolean keepLegacy(NotificationChannel old) {
        return old != null && (old.getImportance() != NotificationManager.IMPORTANCE_LOW
            || old.getLockscreenVisibility() >= Notification.VISIBILITY_SECRET
            || old.getSound() != null || old.shouldVibrate() || old.shouldShowLights()
            || old.canShowBadge() || old.canBypassDnd()
            || (Build.VERSION.SDK_INT >= 29 && old.hasUserSetImportance())
            || (Build.VERSION.SDK_INT >= 30 && old.hasUserSetSound()));
    }

    private static String countdownChannel(Context context, NotificationManager manager) {
        NotificationChannel old = manager.getNotificationChannel(LEGACY);
        if (keepLegacy(old)) return LEGACY;
        NotificationChannel channel = new NotificationChannel(
            CHANNEL, context.getString(R.string.rest_countdown_channel), NotificationManager.IMPORTANCE_DEFAULT);
        channel.setSound(null, null);
        channel.enableVibration(false);
        channel.setShowBadge(false);
        manager.createNotificationChannel(channel);
        if (old != null) manager.deleteNotificationChannel(LEGACY);
        return CHANNEL;
    }

    @PluginMethod
    public void sync(PluginCall call) {
        Context context = getContext();
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        long end = call.getLong("endsAt", 0L);
        try {
            if (end <= System.currentTimeMillis() || !manager.areNotificationsEnabled()) {
                manager.cancel(ID);
                call.resolve();
                return;
            }
            String title = call.getString("title");
            String channel = countdownChannel(context, manager);
            // Promotion is optional. If the OS declines, this same ongoing
            // notification still counts down with no second post or alert.
            boolean promote = false;
            if (Build.VERSION.SDK_INT >= 36) {
                try {
                    promote = manager.canPostPromotedNotifications();
                } catch (SecurityException ignored) {
                    // A restricted profile may deny the promotion check.
                }
            }
            Notification timer = countdown(context, channel, title, end, promote);
            manager.notify(ID, timer);
            call.resolve();
        } catch (RuntimeException error) {
            call.reject("Cannot update rest countdown", error);
        }
    }

    static Notification countdown(Context context, String channel, String title, long end, boolean promote) {
        Intent open = new Intent(context, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap = PendingIntent.getActivity(context, ID, open, PendingIntent.FLAG_IMMUTABLE);
        long remaining = Math.max(1L, end - System.currentTimeMillis());
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, channel)
            .setRequestPromotedOngoing(promote)
            .setSmallIcon(R.drawable.ic_stat_rest)
            .setColor(Color.rgb(31, 138, 59))
            .setContentTitle(title)
            .setContentIntent(tap)
            .setCategory(Notification.CATEGORY_STATUS)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOnlyAlertOnce(true)
            .setOngoing(true)
            .setWhen(end)
            .setShowWhen(promote)
            .setUsesChronometer(promote)
            .setChronometerCountDown(promote)
            .setTimeoutAfter(remaining);

        // Live Updates require the standard template for the status chip.
        // Ordinary templates can hide the header clock when collapsed.
        if (promote) {
            builder.setLargeIcon(Icon.createWithResource(context, R.mipmap.ic_launcher_round));
        } else {
            long base = SystemClock.elapsedRealtime() + remaining;
            RemoteViews expanded = timerRow(context, title, base);
            expanded.setTextViewTextSize(R.id.rest_remaining, TypedValue.COMPLEX_UNIT_SP, 36);
            builder.setStyle(new NotificationCompat.DecoratedCustomViewStyle())
                .setCustomContentView(timerRow(context, title, base))
                .setCustomBigContentView(expanded);
        }
        return builder.build();
    }

    private static RemoteViews timerRow(Context context, String title, long base) {
        RemoteViews row = new RemoteViews(context.getPackageName(), R.layout.rest_countdown);
        row.setTextViewText(R.id.rest_title, title);
        row.setChronometerCountDown(R.id.rest_remaining, true);
        row.setChronometer(R.id.rest_remaining, base, null, true);
        return row;
    }
}
