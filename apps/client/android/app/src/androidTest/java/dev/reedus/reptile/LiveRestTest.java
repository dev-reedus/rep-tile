package dev.reedus.reptile;

import static org.junit.Assert.*;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.widget.Chronometer;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.RemoteViews;
import android.widget.TextView;
import androidx.core.app.NotificationCompat;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import org.junit.Test;
import org.junit.runner.RunWith;

@RunWith(AndroidJUnit4.class)
public class LiveRestTest {
    private final Context context = InstrumentationRegistry.getInstrumentation().getTargetContext();

    private Notification timer(boolean promote) {
        long end = System.currentTimeMillis() + 90000;
        Notification n = LiveRest.countdown(context, "rest_countdown_live", "Rest timer", end, promote);
        assertEquals("rest_countdown_live", n.getChannelId());
        assertEquals(end, n.when);
        assertTrue(n.getTimeoutAfter() > 0 && n.getTimeoutAfter() <= 90000);
        assertTrue((n.flags & Notification.FLAG_ONGOING_EVENT) != 0);
        assertEquals(promote, n.extras.getBoolean(Notification.EXTRA_SHOW_CHRONOMETER));
        assertEquals(promote, n.extras.getBoolean(Notification.EXTRA_CHRONOMETER_COUNT_DOWN));
        assertNotNull(n.contentIntent);
        return n;
    }

    @Test
    public void onlyUpgradeTheUntouchedLowPriorityChannel() {
        NotificationChannel old = new NotificationChannel("rest_countdown", "Rest", NotificationManager.IMPORTANCE_LOW);
        old.setSound(null, null);
        old.setShowBadge(false);
        assertFalse(LiveRest.keepLegacy(old));
        old.setImportance(NotificationManager.IMPORTANCE_NONE);
        assertTrue(LiveRest.keepLegacy(old));
        old.setImportance(NotificationManager.IMPORTANCE_LOW);
        old.setLockscreenVisibility(Notification.VISIBILITY_SECRET);
        assertTrue(LiveRest.keepLegacy(old));
    }

    @Test
    public void ordinaryCountdownNeedsNoPromotion() {
        Notification n = timer(false);
        assertFalse(NotificationCompat.isRequestPromotedOngoing(n));
        assertEquals(Notification.VISIBILITY_PUBLIC, n.visibility);
        assertFalse(n.extras.getBoolean(Notification.EXTRA_SHOW_WHEN));
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
            Chronometer compact = null;
            for (RemoteViews view : new RemoteViews[] { n.contentView, n.bigContentView }) {
                assertNotNull(view);
                View row = view.apply(context, new FrameLayout(context));
                ImageView logo = row.findViewById(R.id.rest_logo);
                assertNotNull(logo.getDrawable());
                TextView title = row.findViewById(R.id.rest_title);
                assertEquals("Rest timer", title.getText().toString());
                Chronometer clock = row.findViewById(R.id.rest_remaining);
                assertTrue(clock.isCountDown());
                if (compact == null) {
                    compact = clock;
                } else {
                    assertEquals(compact.getBase(), clock.getBase());
                    assertTrue(clock.getTextSize() > compact.getTextSize());
                }
                long remaining = clock.getBase() - SystemClock.elapsedRealtime();
                assertEquals(n.when - System.currentTimeMillis(), remaining, 100L);
            }
        });
    }

    @Test
    public void liveUpdateRequestsPromotionAndMatchesStandardNotificationEligibility() {
        if (Build.VERSION.SDK_INT < 36) return;
        Notification n = timer(true);
        assertTrue(NotificationCompat.isRequestPromotedOngoing(n));
        assertEquals("Rest timer", n.extras.getString(Notification.EXTRA_TITLE));
        assertNull(n.contentView);
        assertNotNull(n.getLargeIcon());
        assertFalse((n.flags & Notification.FLAG_GROUP_SUMMARY) != 0);
        // Early Android 16 images can reject even a minimal standard Live
        // Update. Check that the countdown adds no eligibility restrictions.
        Bundle extras = new Bundle();
        extras.putBoolean(NotificationCompat.EXTRA_REQUEST_PROMOTED_ONGOING, true);
        Notification standard = new Notification.Builder(context, n.getChannelId())
            .setSmallIcon(R.drawable.ic_stat_rest)
            .setContentTitle("Timer")
            .setOngoing(true)
            .addExtras(extras)
            .build();
        assertEquals(standard.hasPromotableCharacteristics(), n.hasPromotableCharacteristics());
    }
}
