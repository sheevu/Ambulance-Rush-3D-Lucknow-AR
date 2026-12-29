export interface PlaneDetectorLike {
  _xrRefSpace?: XRReferenceSpace;
  _detectedPlanes?: Map<unknown, unknown>;
  _removePlaneMesh?: (plane: unknown) => void;
  usingSimulatorPlanes?: boolean;
  update: (dt: number, frame: XRFrame) => void;
}

export interface PlaneDetectorGuardHandle {
  resetRefSpace: () => void;
  dispose: () => void;
}

/**
 * Guards against the upstream xrblocks@0.25.0 PlaneDetector bug where
 * `_xrRefSpace` is cached on the first XRFrame and never refreshed or cleared
 * across simulator <-> AR or repeated WebXR sessions, causing:
 *   InvalidStateError: XRSpace and XRFrame sessions do not match.
 *
 * Syncs `_xrRefSpace` to the live renderer reference space on every frame,
 * clears it on session start/end, and cleanly recovers if a session swap
 * happens mid-frame. Restores the original method on dispose().
 */
export function installPlaneDetectorGuard(
  planeDetector: PlaneDetectorLike | undefined,
  getLiveRefSpace: () => XRReferenceSpace | null | undefined
): PlaneDetectorGuardHandle {
  if (!planeDetector || typeof planeDetector.update !== 'function') {
    return {
      resetRefSpace() {},
      dispose() {},
    };
  }

  const originalUpdate = planeDetector.update.bind(planeDetector);
  const rawOriginalUpdate = planeDetector.update;
  let lastSessionRefSpace: XRReferenceSpace | undefined = planeDetector._xrRefSpace;

  const clearCachedPlanes = () => {
    if (planeDetector.usingSimulatorPlanes) return;
    const map = planeDetector._detectedPlanes;
    if (!map || typeof planeDetector._removePlaneMesh !== 'function') return;
    for (const key of Array.from(map.keys())) {
      planeDetector._removePlaneMesh(key);
    }
  };

  const resetRefSpace = () => {
    planeDetector._xrRefSpace = undefined;
    lastSessionRefSpace = undefined;
    clearCachedPlanes();
  };

  const guardedUpdate = (dt: number, frame: XRFrame) => {
    const liveSpace = getLiveRefSpace() ?? undefined;
    if (liveSpace !== lastSessionRefSpace) {
      clearCachedPlanes();
      planeDetector._xrRefSpace = liveSpace;
      lastSessionRefSpace = liveSpace;
    } else if (!planeDetector._xrRefSpace && liveSpace) {
      planeDetector._xrRefSpace = liveSpace;
      lastSessionRefSpace = liveSpace;
    }
    if (!frame || !planeDetector._xrRefSpace) {
      return;
    }
    try {
      originalUpdate(dt, frame);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const isSessionMismatch =
        (err instanceof DOMException && err.name === 'InvalidStateError') ||
        /sessions do not match|InvalidStateError/i.test(msg);
      if (isSessionMismatch) {
        resetRefSpace();
        return;
      }
      throw err;
    }
  };

  planeDetector.update = guardedUpdate;

  return {
    resetRefSpace,
    dispose() {
      if (planeDetector.update === guardedUpdate) {
        planeDetector.update = rawOriginalUpdate;
      }
      lastSessionRefSpace = undefined;
    },
  };
}
