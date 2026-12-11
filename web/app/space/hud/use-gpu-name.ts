import { useEffect, type RefObject } from "react";

function adapterName(info?: GPUAdapterInfo) {
  const parts = [...new Set([info?.vendor, info?.architecture].filter(Boolean))];
  return (parts.join(" ") || info?.description || "WEBGPU").toUpperCase();
}

export function useGpuName(target: RefObject<HTMLElement | null>) {
  useEffect(() => {
    navigator.gpu
      ?.requestAdapter({ powerPreference: "low-power" })
      .then((adapter) => {
        if (target.current) target.current.textContent = adapterName(adapter?.info);
      })
      .catch(() => {});
  }, [target]);
}
