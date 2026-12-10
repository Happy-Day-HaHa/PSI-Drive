import type { Metadata } from "next";
import { PedalDeviceMonitor } from "@/components/PedalDeviceMonitor";

export const metadata: Metadata = {
  title: "실시간 페달 | PSI Studio",
};

export default function DevicePage() {
  return <PedalDeviceMonitor />;
}
