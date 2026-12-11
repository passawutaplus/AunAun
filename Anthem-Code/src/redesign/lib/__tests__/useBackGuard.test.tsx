import { describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation, useNavigate, type NavigateFunction } from "react-router-dom";
import { useBackGuard } from "../useBackGuard";

type Api = ReturnType<typeof useBackGuard> & { navigate: NavigateFunction; path: string; trapped: boolean };

function setup(initialActive: boolean) {
  const onBack = vi.fn();
  const api = {} as Api;
  let active = initialActive;
  function Editor() {
    const g = useBackGuard(active, onBack, "/home");
    const location = useLocation();
    Object.assign(api, g, { path: location.pathname, trapped: !!(location.state as Record<string, unknown> | null)?.scBackTrap });
    return null;
  }
  function Probe() {
    const location = useLocation();
    api.navigate = useNavigate();
    if (location.pathname !== "/edit" && location.pathname !== "/edit/2") Object.assign(api, { path: location.pathname, trapped: false });
    return null;
  }
  const view = render(
    <MemoryRouter initialEntries={["/prev", "/edit"]} initialIndex={1}>
      <Probe />
      <Routes>
        <Route path="/edit" element={<Editor />} />
        <Route path="/edit/2" element={<Editor />} />
        <Route path="*" element={null} />
      </Routes>
    </MemoryRouter>,
  );
  const setActive = (v: boolean) => {
    active = v;
    view.rerender(
      <MemoryRouter initialEntries={["/prev", "/edit"]} initialIndex={1}>
        <Probe />
        <Routes>
          <Route path="/edit" element={<Editor />} />
          <Route path="/edit/2" element={<Editor />} />
          <Route path="*" element={null} />
        </Routes>
      </MemoryRouter>,
    );
  };
  const back = () => act(() => void api.navigate(-1));
  return { api, onBack, back, setActive };
}

describe("useBackGuard", () => {
  it("Back with unsaved work asks (onBack) and stays on the page", () => {
    const { api, onBack, back } = setup(true);
    expect(api.trapped).toBe(true);
    back();
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(api.path).toBe("/edit");
    expect(api.trapped).toBe(true);
    back();
    expect(onBack).toHaveBeenCalledTimes(2);
    expect(api.path).toBe("/edit");
  });

  it("Back goes on as usual once nothing is left to lose", () => {
    const { api, onBack, back, setActive } = setup(true);
    setActive(false);
    back();
    expect(onBack).not.toHaveBeenCalled();
    expect(api.path).toBe("/prev");
  });

  it("leave() goes back past the trap; leave(to) leaves no trap behind", () => {
    const a = setup(true);
    act(() => a.api.leave());
    expect(a.api.path).toBe("/prev");

    const b = setup(true);
    act(() => b.api.leave("/studio"));
    expect(b.api.path).toBe("/studio");
    b.setActive(false);
    b.back();
    // Under /studio is the page itself, not a second copy of it.
    expect(b.api.path).toBe("/edit");
    expect(b.api.trapped).toBe(false);
  });

  it("replace() keeps the trap when the page changes its own URL", () => {
    const { api, onBack, back } = setup(true);
    act(() => api.replace("/edit/2"));
    expect(api.path).toBe("/edit/2");
    expect(api.trapped).toBe(true);
    back();
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(api.path).toBe("/edit/2");
  });
});
