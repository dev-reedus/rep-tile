// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import en from "../i18n/en.json";
import { initI18n } from "../i18n/i18n.ts";
import { UpdateBanner } from "./UpdateBanner.tsx";

beforeAll(async () => {
  await initI18n("en");
});

describe("UpdateBanner", () => {
  it("is hidden while no update waits", () => {
    render(<UpdateBanner needRefresh={false} onReload={() => undefined} />);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("offers a reload when an update is ready", async () => {
    const onReload = vi.fn();
    render(<UpdateBanner needRefresh onReload={onReload} />);
    expect(screen.getByRole("status")).toHaveTextContent(en.pwa.updateReady);
    await userEvent.click(screen.getByRole("button", { name: en.pwa.reload }));
    expect(onReload).toHaveBeenCalledOnce();
  });
});
