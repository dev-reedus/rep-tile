package dev.reedus.reptile;

import static org.junit.Assert.assertEquals;

import org.junit.Test;

public class NavigationBarBackdropTest {
    @Test
    public void translucentTintContrastsWithSystemButtons() {
        assertEquals(0xE0FFFFFF, NavigationBarBackdrop.tint(true));
        assertEquals(0xE0181D1B, NavigationBarBackdrop.tint(false));
    }

    @Test
    public void coversOnlyButtonBarsOverlappingContent() {
        assertEquals(144, NavigationBarBackdrop.height(144, 144));
        assertEquals(0, NavigationBarBackdrop.height(72, 0));
        assertEquals(0, NavigationBarBackdrop.height(0, 144));
        assertEquals(0, NavigationBarBackdrop.height(0, 0));
    }
}
