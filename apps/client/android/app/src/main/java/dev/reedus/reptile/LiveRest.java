package dev.reedus.reptile;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "LiveRest")
public class LiveRest extends Plugin {
    // Separate from the audible alarm (1001). Android owns the ticks and expiry.
    private static final int ID = 1002;
    private static final String CHANNEL = "rest_countdown";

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
            NotificationChannel channel = new NotificationChannel(
                CHANNEL, context.getString(R.string.rest_countdown_channel), NotificationManager.IMPORTANCE_LOW);
            channel.setSound(null, null);
            channel.setShowBadge(false);
            manager.createNotificationChannel(channel);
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
            Notification timer = countdown(context, title, end, promote);
            manager.notify(ID, timer);
            call.resolve();
        } catch (RuntimeException error) {
            call.reject("Cannot update rest countdown", error);
        }
    }

    static Notification countdown(Context context, String title, long end, boolean promote) {
        Intent open = new Intent(context, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent tap = PendingIntent.getActivity(context, ID, open, PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(context, CHANNEL)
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
            .setShowWhen(true)
            .setUsesChronometer(true)
            .setChronometerCountDown(true)
            .setTimeoutAfter(Math.max(1L, end - System.currentTimeMillis()))
            .build();
    }
}
