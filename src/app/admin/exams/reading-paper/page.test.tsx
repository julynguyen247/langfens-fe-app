// @vitest-environment happy-dom
import React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react";
import { describe, expect, it, vi } from "vitest";

const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock }),
}));

import ReadingPaperRedirect from "./page";

describe("Legacy /admin/exams/reading-paper redirect", () => {
  it("redirects legacy admin reading-paper route to unified /admin/generate", async () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(ReadingPaperRedirect));
    });

    expect(replaceMock).toHaveBeenCalledWith("/admin/generate");
    const link = container.querySelector("a");
    expect(link?.getAttribute("href")).toBe("/admin/generate");

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
