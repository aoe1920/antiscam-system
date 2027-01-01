"use client";

import { Component, type ReactNode } from "react";

interface State {
  failed: boolean;
}

interface Props {
  children: ReactNode;
  note?: string;
}

export default class MapBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <p className="area-map area-map-fail" role="status">
          Không hiển thị được bản đồ. {this.props.note ?? "Danh sách cảnh báo bên dưới vẫn đầy đủ."}
        </p>
      );
    }
    return this.props.children;
  }
}
