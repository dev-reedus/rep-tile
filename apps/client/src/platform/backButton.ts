type Deps = {
  native: boolean;
  addListener: (
    event: "backButton",
    fn: (e: { canGoBack: boolean }) => void,
  ) => unknown;
  back: () => void;
  exit: () => void;
};

/**
 * Android's hardware back button: step back through the app's history
 * (closing the open workout first, since opening it pushed an entry), and
 * leave the app only from the start of history.
 */
export function installBackButton(deps: Deps): void {
  if (!deps.native) return;
  deps.addListener("backButton", ({ canGoBack }) => {
    if (canGoBack) deps.back();
    else deps.exit();
  });
}
