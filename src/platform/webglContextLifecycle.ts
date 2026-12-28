type LoseContextExtension = {
  loseContext(): void;
};

type WebglContextWithExtensions = {
  getExtension(name: string): unknown;
};

const WEBGL_CONTEXT_NAMES = ["webgl2", "webgl", "experimental-webgl"] as const;

export function webglEngineOptions(antialias: boolean, preserveDrawingBuffer: boolean, restoreWebGLContext = true) {
  return {
    antialias,
    alpha: true,
    stencil: true,
    preserveDrawingBuffer,
    premultipliedAlpha: false,
    disableWebGL2Support: false,
    doNotHandleContextLost: !restoreWebGLContext
  };
}

export function releaseCanvasWebglContext(
  canvas: Pick<HTMLCanvasElement, "getContext" | "width" | "height">
): boolean {
  for (const contextName of WEBGL_CONTEXT_NAMES) {
    let context: WebglContextWithExtensions | null;
    try {
      context = canvas.getContext(contextName) as WebglContextWithExtensions | null;
    } catch {
      continue;
    }

    if (!context) {
      continue;
    }

    try {
      const extension = context.getExtension("WEBGL_lose_context") as LoseContextExtension | null;
      if (!extension) {
        return false;
      }
      // WebKit can only shrink the drawing buffer while the context is live.
      canvas.width = canvas.height = 1;
      extension.loseContext();
      return true;
    } catch {
      return false;
    }
  }

  return false;
}
