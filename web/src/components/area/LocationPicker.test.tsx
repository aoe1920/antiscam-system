import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";

const h = vi.hoisted(() => ({ map: null as null | { value: unknown; view: unknown; onPick: (at: { lat: number; lng: number }) => void } }));
vi.mock("next/dynamic", () => ({
  default: () => (p: NonNullable<typeof h.map>) => {
    h.map = p;
    return <div data-testid="place-map" />;
  },
}));

import LocationPicker from "./LocationPicker";
import type { LatLng } from "@/lib/area";

const seen = vi.fn();
function Host({ start = null }: { start?: LatLng | null }) {
  const [at, setAt] = useState<LatLng | null>(start);
  return (
    <LocationPicker
      value={at}
      onChange={(next) => {
        seen(next);
        setAt(next);
      }}
    />
  );
}

describe("LocationPicker", () => {
  const get = vi.fn();
  beforeEach(() => {
    vi.stubGlobal("navigator", { ...navigator, geolocation: { getCurrentPosition: get } });
  });
  afterEach(() => {
    seen.mockReset();
    get.mockReset();
    vi.unstubAllGlobals();
  });

  it("chọn tỉnh rồi quận thì có vị trí và bản đồ chuyển tới đó", async () => {
    const u = userEvent.setup();
    render(<Host />);
    expect(screen.getByLabelText("Quận, huyện")).toBeDisabled();
    await u.selectOptions(screen.getByLabelText("Tỉnh, thành phố"), "Hà Nội");
    expect(seen).not.toHaveBeenCalled();
    await u.selectOptions(screen.getByLabelText("Quận, huyện"), "Quận Cầu Giấy");
    expect(seen).toHaveBeenLastCalledWith({ lat: 21.034, lng: 105.79 });
    expect(screen.getByRole("status")).toHaveTextContent("Gần Quận Cầu Giấy, Hà Nội");
    expect(h.map?.view).toMatchObject({ lat: 21.034, lng: 105.79 });
    expect(get).not.toHaveBeenCalled();
  });

  it("chạm bản đồ để chọn, chọn lại được, bỏ chọn được", async () => {
    const u = userEvent.setup();
    render(<Host />);
    expect(screen.getByRole("status")).toHaveTextContent("Chưa chọn nơi nào");
    act(() => h.map?.onPick({ lat: 16.06, lng: 108.22 }));
    expect(screen.getByRole("status")).toHaveTextContent("Gần Quận Hải Châu, Đà Nẵng");
    await u.click(screen.getByRole("button", { name: "Bỏ chọn" }));
    expect(seen).toHaveBeenLastCalledWith(null);
    expect(screen.queryByRole("button", { name: "Bỏ chọn" })).toBeNull();
  });

  it("chạm ra ngoài Việt Nam thì báo và giữ nơi đã chọn", () => {
    render(<Host start={{ lat: 21.034, lng: 105.79 }} />);
    act(() => h.map?.onPick({ lat: 13.75, lng: 100.5 }));
    expect(screen.getByRole("alert")).toHaveTextContent("Nơi này nằm ngoài Việt Nam");
    expect(seen).not.toHaveBeenCalled();
  });

  it("chỉ đọc vị trí của máy khi bấm nút", async () => {
    const u = userEvent.setup();
    render(<Host />);
    expect(get).not.toHaveBeenCalled();
    get.mockImplementation((ok: PositionCallback) => ok({ coords: { latitude: 10.755, longitude: 106.667 } } as GeolocationPosition));
    await u.click(screen.getByRole("button", { name: "Tôi đang ở nơi đó" }));
    expect(seen).toHaveBeenLastCalledWith({ lat: 10.755, lng: 106.667 });
    get.mockImplementation((_ok: PositionCallback, fail: PositionErrorCallback) => fail({ code: 1 } as GeolocationPositionError));
    await u.click(screen.getByRole("button", { name: "Tôi đang ở nơi đó" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Bạn chưa cho phép truy cập vị trí.");
  });

  it("ẩn nút vị trí của máy khi tắt allowGps", () => {
    render(<LocationPicker value={null} onChange={seen} allowGps={false} compact />);
    expect(screen.queryByRole("button", { name: "Tôi đang ở nơi đó" })).toBeNull();
  });
});
