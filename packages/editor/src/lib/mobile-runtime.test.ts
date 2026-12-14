import { expect, it, vi } from "vitest";
import { initializeMobileRuntime, MOBILE_LINK_EVENT, MOBILE_PAUSE_EVENT } from "./mobile-runtime";

const mocks = vi.hoisted(() => ({
    listener: vi.fn(async (_name: string, _handler: (event: { isActive: boolean; url: string }) => void) => undefined),
    launch: vi.fn(async () => ({ url: "writeme://share?text=cold" })),
    open: vi.fn(async () => undefined),
    style: vi.fn(async () => undefined),
}));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => true } }));
vi.mock("@capacitor/app", () => ({ App: { addListener: mocks.listener, getLaunchUrl: mocks.launch } }));
vi.mock("@capacitor/browser", () => ({ Browser: { open: mocks.open } }));
vi.mock("@capacitor/status-bar", () => ({
    StatusBar: { setStyle: mocks.style },
    Style: { Dark: "DARK", Light: "LIGHT" },
}));

it("bridges backgrounding, matches system chrome and opens external links in the native browser", async () => {
    document.documentElement.classList.add("dark");
    const pause = vi.fn();
    window.addEventListener(MOBILE_PAUSE_EVENT, pause);
    const links: Array<unknown> = [];
    window.addEventListener(MOBILE_LINK_EVENT, (event) => links.push((event as CustomEvent).detail));
    await initializeMobileRuntime();
    expect(mocks.style).toHaveBeenCalledWith({ style: "DARK" });
    const [handler, openUrl] = mocks.listener.mock.calls.map((call) => call[1]);
    openUrl?.({ isActive: true, url: "writeme://share?text=warm" });
    expect(links).toEqual(["writeme://share?text=cold", "writeme://share?text=warm"]);
    handler?.({ isActive: false, url: "" });
    expect(pause).toHaveBeenCalledOnce();
    handler?.({ isActive: true, url: "" });
    expect(pause).toHaveBeenCalledOnce();
    const anchor = document.createElement("a");
    anchor.href = "https://www.writeme.dev/about";
    document.body.append(anchor);
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    anchor.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(mocks.open).toHaveBeenCalledWith({ url: anchor.href });
    anchor.remove();
    window.removeEventListener(MOBILE_PAUSE_EVENT, pause);
});
