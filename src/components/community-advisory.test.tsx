// @vitest-environment jsdom

import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CommunityAdvisory from "./community-advisory";

(globalThis as typeof globalThis & {
  IS_REACT_ACT_ENVIRONMENT: boolean;
}).IS_REACT_ACT_ENVIRONMENT = true;

const roots: ReturnType<typeof createRoot>[] = [];

async function renderComponent() {
  const container = document.createElement("div");
  document.body.appendChild(container);

  const root = createRoot(container);
  roots.push(root);

  await act(async () => {
    root.render(
      <CommunityAdvisory
        city="Delhi"
        aqi={154}
        timestamp="2026-11-24T20:00"
        source="Open-Meteo"
        stale={false}
      />,
    );
  });

  return container;
}

async function waitForAdvisoryUrl(container: HTMLElement) {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 10));
  });

  return container.querySelector<HTMLTextAreaElement>("textarea")!.value;
}

function setClipboard(writeText: ReturnType<typeof vi.fn>) {
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
}

function setShare(share?: ReturnType<typeof vi.fn>) {
  Object.defineProperty(navigator, "share", {
    configurable: true,
    value: share,
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
  setClipboard(vi.fn().mockResolvedValue(undefined));
  setShare(undefined);
});

afterEach(async () => {
  await act(async () => {
    roots.splice(0).forEach((root) => root.unmount());
  });
  document.body.innerHTML = "";
});

describe("CommunityAdvisory", () => {
  it("renders the advisory and both actions", async () => {
    const container = await renderComponent();

    expect(container.textContent).toContain("Copy advisory");
    expect(container.textContent).toContain("Share");
    expect(container.querySelector("textarea")?.value).toContain("Delhi");
  });

  it("copies the advisory successfully", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard(writeText);

    const container = await renderComponent();
    const updatedValue = await waitForAdvisoryUrl(container);

    await act(async () => {
      container.querySelector<HTMLButtonElement>("button")?.click();
    });

    expect(writeText).toHaveBeenCalledWith(updatedValue);
    expect(container.textContent).toContain("Advisory copied.");
  });

  it("shows a message when clipboard access fails", async () => {
    setClipboard(vi.fn().mockRejectedValue(new Error("Clipboard denied")));

    const container = await renderComponent();

    await act(async () => {
      container.querySelector<HTMLButtonElement>("button")?.click();
    });

    expect(container.textContent).toContain("Clipboard access is unavailable.");
  });

  it("shares the advisory successfully", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    setShare(share);

    const container = await renderComponent();
    const updatedValue = await waitForAdvisoryUrl(container);
    const buttons = container.querySelectorAll("button");

    await act(async () => {
      buttons[1].click();
    });

    expect(share).toHaveBeenCalledWith({
      title: "AIRWISE AI · Delhi air advisory",
      text: updatedValue,
    });
    expect(container.textContent).toContain("Advisory shared.");
  });

  it("handles cancelled sharing", async () => {
    const share = vi.fn().mockRejectedValue(
      new DOMException("Cancelled", "AbortError"),
    );
    setShare(share);

    const container = await renderComponent();

    await act(async () => {
      container.querySelectorAll("button")[1].click();
    });

    expect(container.textContent).toContain("Sharing cancelled.");
  });

  it("handles other sharing errors", async () => {
    setShare(vi.fn().mockRejectedValue(new Error("Share failed")));

    const container = await renderComponent();

    await act(async () => {
      container.querySelectorAll("button")[1].click();
    });

    expect(container.textContent).toContain(
      "The advisory could not be shared.",
    );
  });

  it("falls back to copying when native sharing is unavailable", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    setClipboard(writeText);
    setShare(undefined);

    const container = await renderComponent();

    await act(async () => {
      container.querySelectorAll("button")[1].click();
    });

    expect(writeText).toHaveBeenCalled();
    expect(container.textContent).toContain("Advisory copied.");
  });
});