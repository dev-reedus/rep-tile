package dev.reedus.reptile;

import android.app.Activity;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;

final class NavigationBarBackdrop {
    static int tint(boolean darkIcons) {
        // Match .phone-nav's 88% opacity and surface colors, using the
        // system button contrast even when the app theme differs.
        return darkIcons ? 0xE0FFFFFF : 0xE0181D1B;
    }

    static int height(int navigationBottom, int tappableBottom) {
        // Gesture navigation has no tappable buttons. Capacitor may also have
        // already reserved the navigation area before dispatching these insets.
        return tappableBottom > 0 ? navigationBottom : 0;
    }

    static void install(Activity activity) {
        View backdrop = new View(activity);
        FrameLayout.LayoutParams layout = new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, 0, Gravity.BOTTOM
        );
        ViewCompat.setOnApplyWindowInsetsListener(backdrop, (view, insets) -> {
            int height = height(
                insets.getInsets(WindowInsetsCompat.Type.navigationBars()).bottom,
                insets.getInsets(WindowInsetsCompat.Type.tappableElement()).bottom
            );
            if (layout.height != height) {
                layout.height = height;
                view.setLayoutParams(layout);
            }
            boolean darkIcons = WindowCompat.getInsetsController(
                activity.getWindow(), view
            ).isAppearanceLightNavigationBars();
            view.setBackgroundColor(tint(darkIcons));
            return insets;
        });
        activity.addContentView(backdrop, layout);
    }
}
