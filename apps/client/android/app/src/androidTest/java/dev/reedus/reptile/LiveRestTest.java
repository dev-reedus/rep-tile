package dev.reedus.reptile;

import static org.junit.Assert.*;

import android.app.Notification;
import android.content.Context;
import android.os.Build;
import android.os.Bundle;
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
        Notification n = LiveRest.countdown(context, "Rest timer", end, promote);
        assertEquals("rest_countdown", n.getChannelId());
        assertEquals(end, n.when);
        assertTrue(n.getTimeoutAfter() > 0 && n.getTimeoutAfter() <= 90000);
        assertTrue((n.flags & Notification.FLAG_ONGOING_EVENT) != 0);
        assertTrue(n.extras.getBoolean(Notification.EXTRA_SHOW_CHRONOMETER));
        assertTrue(n.extras.getBoolean(Notification.EXTRA_CHRONOMETER_COUNT_DOWN));
        assertNotNull(n.contentIntent);
        return n;
    }

    @Test
    public void ordinaryCountdownNeedsNoPromotion() {
        assertFalse(NotificationCompat.isRequestPromotedOngoing(timer(false)));
    }

    @Test
    public void liveUpdateRequestsPromotionAndMatchesStandardNotificationEligibility() {
        if (Build.VERSION.SDK_INT < 36) return;
        Notification n = timer(true);
        assertTrue(NotificationCompat.isRequestPromotedOngoing(n));
        assertEquals("Rest timer", n.extras.getString(Notification.EXTRA_TITLE));
        assertNull(n.contentView);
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
