import { ContextProvider } from "@lit/context";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiContext } from "../../src/data/context";
import "../../src/onboarding/onboarding-skip-analytics";

// Without this step a new installation can not be finished, and the element
// gets nothing from its parent, so no type check notices when it breaks.

const mount = (callApi: ReturnType<typeof vi.fn>) => {
  const host = document.createElement("div");
  document.body.append(host);
  new ContextProvider(host, {
    context: apiContext,
    initialValue: { callApi } as any,
  });
  const done = vi.fn();
  host.addEventListener("onboarding-step", (ev) =>
    done((ev as CustomEvent).detail)
  );
  host.append(document.createElement("onboarding-skip-analytics"));
  return done;
};

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe("onboarding-skip-analytics", () => {
  it("completes the step without asking anything", async () => {
    const callApi = vi.fn().mockResolvedValue({});
    const done = mount(callApi);
    await vi.waitFor(() => {
      expect(done).toHaveBeenCalledWith({ type: "analytics" });
    });
    expect(callApi).toHaveBeenCalledExactlyOnceWith(
      "POST",
      "onboarding/analytics"
    );
  });

  it("tries again when Core is not ready", async () => {
    vi.useFakeTimers();
    const callApi = vi
      .fn()
      .mockRejectedValueOnce({ status_code: 500, body: { message: "Wait" } })
      .mockResolvedValue({});
    const done = mount(callApi);
    await vi.advanceTimersByTimeAsync(100);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5000);
    expect(done).toHaveBeenCalledOnce();
  });

  it("goes on when the step was done already", async () => {
    const done = mount(vi.fn().mockRejectedValue({ status_code: 403 }));
    await vi.waitFor(() => {
      expect(done).toHaveBeenCalledOnce();
    });
  });
});
