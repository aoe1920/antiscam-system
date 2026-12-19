"use client";

import { Component, type ReactNode } from "react";

interface State {
  failed: boolean;
}

/** Bản đồ lỗi thì chỉ phần bản đồ báo lỗi, phần còn lại của trang vẫn dùng được. */
export default class MapBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <p className="area-map area-map-fail" role="status">
          Không hiển thị được bản đồ. Danh sách cảnh báo bên dưới vẫn đầy đủ.
        </p>
      );
    }
    return this.props.children;
  }
}
