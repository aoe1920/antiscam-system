import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const h = vi.hoisted(() => ({
  fetchNearbyAlerts: vi.fn(),
  mapProps: [] as { center: { lat: number; lng: number } | null; alerts: unknown[] }[],
  crash: false,
}));
vi.mock("@/lib/api", () => ({ smartGuardApi: { fetchNearbyAlerts: h.fetchNearbyAlerts } }));
vi.mock("next/dynamic", () => ({
  default: () => (p: { center: { lat: number; lng: number } | null; alerts: unknown[] }) => {
    h.mapProps.push(p);
    if (h.crash) throw new Error("leaflet hỏng");
    return <div data-testid="area-map" />;
  },
}));

import AreaPanel from "./AreaPanel";

const ALERTS = [
  { id: "rep_1", title: "Lừa cọc phòng hẻm 227", lat: 10.76, lng: 106.68, distance_meters: null, risk_level: "CRITICAL" },
  { id: "rep_2", title: "Tuyển CTV nạp tiền", lat: 21.03, lng: 105.85, distance_meters: null, risk_level: "HIGH_RISK" },
  { id: "rep_3", title: "Giả công an", lat: 10.78, lng: 106.69, distance_meters: null, risk_level: "CRITICAL" },
];
const SAI_GON = { coords: { latitude: 10.779, longitude: 106.69 } } as GeolocationPosition;

function stubGeo(impl: (ok: PositionCallback, fail: PositionErrorCallback) => void) {
  vi.stubGlobal("navigator", { ...navigator, geolocation: { getCurrentPosition: impl } });
}

describe("AreaPanel", () => {
  beforeEach(() => {
    h.mapProps.length = 0;
    h.crash = false;
    h.fetchNearbyAlerts.mockResolvedValue(ALERTS);
  });
  afterEach(() => {
    h.fetchNearbyAlerts.mockReset();
    vi.unstubAllGlobals();
  });

  it("chưa có vị trí thì hiện cảnh báo cả nước, không có tâm và không ghi khoảng cách", async () => {
    render(<AreaPanel />);
    expect(h.fetchNearbyAlerts).toHaveBeenCalledWith();
    const list = await screen.findByRole("list", { name: "Danh sách cảnh báo" });
    expect(within(list).getAllByRole("listitem").map((r) => r.textContent)).toEqual([
      "Lừa cọc phòng hẻm 227, mức Nguy hiểm",
      "Tuyển CTV nạp tiền, mức Nguy cơ cao",
      "Giả công an, mức Nguy hiểm",
    ]);
    expect(screen.getByText(/Đang hiện cảnh báo trên cả nước/)).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Bản đồ: 3 điểm cảnh báo" })).toBeInTheDocument();
    expect(h.mapProps.at(-1)?.center).toBeNull();
  });

  it("không tự hỏi quyền vị trí; bấm nút thì lọc 3 km ngay trên máy, không gửi vị trí đi", async () => {
    const get = vi.fn((ok: PositionCallback) => ok(SAI_GON));
    stubGeo(get);
    const u = userEvent.setup();
    render(<AreaPanel />);
    await screen.findByRole("list");
    expect(get).not.toHaveBeenCalled();
    await u.click(screen.getByRole("button", { name: "Dùng vị trí của tôi" }));
    expect(screen.getByText("Quanh vị trí hiện tại của bạn")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((r) => r.textContent)).toEqual(["Giả công an, mức Nguy hiểm111 m", "Lừa cọc phòng hẻm 227, mức Nguy hiểm2,4 km"]);
    expect(h.mapProps.at(-1)?.center).toEqual({ lat: 10.779, lng: 106.69 });
    expect(screen.getByRole("group", { name: "Bản đồ: vòng tròn 3 km và 2 điểm cảnh báo" })).toBeInTheDocument();
    expect(h.fetchNearbyAlerts.mock.calls).toEqual([[]]);
  });

  it("bị từ chối quyền vị trí thì báo rõ và vẫn hiện cả nước", async () => {
    stubGeo((_ok, fail) => fail({ code: 1 } as GeolocationPositionError));
    const u = userEvent.setup();
    render(<AreaPanel />);
    await screen.findByRole("list");
    await u.click(screen.getByRole("button", { name: "Dùng vị trí của tôi" }));
    expect(screen.getByRole("status")).toHaveTextContent("Bạn chưa cho phép truy cập vị trí.");
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(h.mapProps.at(-1)?.center).toBeNull();
  });

  it("tải lỗi thì có nút thử lại", async () => {
    h.fetchNearbyAlerts.mockRejectedValueOnce(new Error("mạng"));
    const u = userEvent.setup();
    render(<AreaPanel />);
    await u.click(await screen.findByRole("button", { name: "Thử lại" }));
    expect(h.fetchNearbyAlerts).toHaveBeenCalledTimes(2);
    expect(await screen.findByRole("list")).toBeInTheDocument();
  });

  it("không có cảnh báo thì nói rõ", async () => {
    h.fetchNearbyAlerts.mockResolvedValue([]);
    render(<AreaPanel />);
    expect(await screen.findByText("Chưa có cảnh báo nào gần đây.")).toBeInTheDocument();
  });

  it("quanh mình không có cảnh báo thì nói về khu vực này", async () => {
    h.fetchNearbyAlerts.mockResolvedValue([ALERTS[1]]);
    stubGeo((ok) => ok(SAI_GON));
    const u = userEvent.setup();
    render(<AreaPanel />);
    await screen.findByRole("list");
    await u.click(screen.getByRole("button", { name: "Dùng vị trí của tôi" }));
    expect(screen.getByText("Chưa có cảnh báo nào trong khu vực này.")).toBeInTheDocument();
  });

  it("bản đồ lỗi thì chỉ phần bản đồ báo lỗi, danh sách vẫn hiện", async () => {
    h.crash = true;
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<AreaPanel />);
    expect(screen.getByText(/Không hiển thị được bản đồ/)).toBeInTheDocument();
    expect(await screen.findByRole("list", { name: "Danh sách cảnh báo" })).toBeInTheDocument();
  });

  it("autoLocate=true tự xin vị trí một lần khi vừa vào trang", async () => {
    sessionStorage.clear();
    const get = vi.fn((ok: PositionCallback) => ok({ coords: { latitude: 10.77, longitude: 106.69 } } as GeolocationPosition));
    stubGeo(get);
    render(<AreaPanel autoLocate />);
    await screen.findByText("Quanh vị trí hiện tại của bạn");
    expect(get).toHaveBeenCalledTimes(1);
    expect(h.fetchNearbyAlerts.mock.calls).toEqual([[]]);
  });

  it("embedded bỏ khung kính và ẩn tiêu đề khỏi mắt nhìn vì bảng chứa đã có tiêu đề", async () => {
    render(<AreaPanel embedded />);
    const region = screen.getByRole("region", { name: "Bản đồ cảnh báo 3 km" });
    expect(region).toHaveClass("area-embedded");
    expect(region).not.toHaveClass("glass");
    expect(screen.getByRole("heading", { name: "Bản đồ cảnh báo 3 km" })).toHaveClass("sr-only");
    expect(await screen.findByText("Lừa cọc phòng hẻm 227")).toBeInTheDocument();
  });

  it("mặc định vẫn là khung kính có tiêu đề hiện rõ", () => {
    render(<AreaPanel />);
    const region = screen.getByRole("region", { name: "Bản đồ cảnh báo 3 km" });
    expect(region).toHaveClass("glass");
    expect(screen.getByRole("heading", { name: "Bản đồ cảnh báo 3 km" })).not.toHaveClass("sr-only");
  });
});
