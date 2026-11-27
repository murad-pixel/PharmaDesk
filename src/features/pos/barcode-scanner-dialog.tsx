"use client";

import * as React from "react";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { Button } from "@/components/ui/button";
import { Camera, X } from "lucide-react";

interface BarcodeScannerDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onDetected: (barcode: string) => void;
}

export function BarcodeScannerDialog({
  isOpen,
  onClose,
  onDetected,
}: BarcodeScannerDialogProps) {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [error, setError] = React.useState<string | null>(null);
  const readerRef = React.useRef<BrowserMultiFormatReader | null>(null);

  React.useEffect(() => {
    if (!isOpen) return;

    setError(null);
    const codeReader = new BrowserMultiFormatReader();
    readerRef.current = codeReader;

    let mounted = true;

    async function startScan() {
      try {
        const videoInputDevices = await BrowserMultiFormatReader.listVideoInputDevices();
        if (!mounted) return;

        if (videoInputDevices.length === 0) {
          setError("No camera device found on this machine.");
          return;
        }

        // Prefer back camera if available, otherwise first camera
        const backCamera = videoInputDevices.find((dev) =>
          dev.label.toLowerCase().includes("back") ||
          dev.label.toLowerCase().includes("rear") ||
          dev.label.toLowerCase().includes("environment"),
        );
        const selectedDeviceId = backCamera ? backCamera.deviceId : videoInputDevices[0].deviceId;

        if (videoRef.current) {
          await codeReader.decodeFromVideoDevice(
            selectedDeviceId,
            videoRef.current,
            (result, err) => {
              if (result && mounted) {
                onDetected(result.getText());
                onClose();
              }
            },
          );
        }
      } catch (err) {
        if (mounted) {
          setError("Unable to access camera. Please verify camera permissions.");
        }
      }
    }

    startScan();

    return () => {
      mounted = false;
      // Stop scanner
      if (videoRef.current && videoRef.current.srcObject) {
        const stream = videoRef.current.srcObject as MediaStream;
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [isOpen, onDetected, onClose]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-teal-700" />
            <h2 className="text-base font-bold text-slate-900">Scan Barcode with Camera</h2>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="h-5 w-5" />
          </Button>
        </div>

        <div className="mt-4">
          {error ? (
            <div className="rounded-lg bg-red-50 p-4 text-center text-sm text-red-700">
              {error}
              <p className="mt-2 text-xs text-slate-500">
                You can also type or use an external USB barcode scanner into the search box.
              </p>
            </div>
          ) : (
            <div className="relative overflow-hidden rounded-lg bg-black aspect-video flex items-center justify-center">
              <video ref={videoRef} className="h-full w-full object-cover" />
              <div className="pointer-events-none absolute inset-x-8 top-1/2 h-0.5 -translate-y-1/2 bg-red-500 shadow-sm animate-pulse" />
            </div>
          )}
        </div>

        <div className="mt-4 text-center text-xs text-slate-500">
          Point your device camera at the medicine barcode to add directly to cart.
        </div>
      </div>
    </div>
  );
}
