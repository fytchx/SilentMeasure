import { Application, Container, TextureStyle } from 'pixi.js';

export interface SceneLayers {
  groundLayer: Container;
  decalAndTelegraphLayer: Container;
  ySortWorldLayer: Container;
  vfxAdditiveLayer: Container;
  lightingOverlayLayer: Container;
  floatingTextLayer: Container;
}

export class Renderer {
  readonly app = new Application();
  layers!: SceneLayers;

  async init(host: HTMLElement): Promise<void> {
    TextureStyle.defaultOptions.scaleMode = 'nearest';

    await this.app.init({
      resizeTo: host,
      antialias: false,
      roundPixels: true,
      backgroundColor: 0x0b0c10,
      backgroundAlpha: 1,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });
    host.appendChild(this.app.canvas);

    const groundLayer = new Container({ label: 'groundLayer' });
    groundLayer.interactiveChildren = false;

    const decalAndTelegraphLayer = new Container({ label: 'decalAndTelegraphLayer' });
    decalAndTelegraphLayer.interactiveChildren = false;

    const ySortWorldLayer = new Container({ label: 'ySortWorldLayer' });
    ySortWorldLayer.sortableChildren = true; // zIndex = footY (engine/YSort)

    const vfxAdditiveLayer = new Container({ label: 'vfxAdditiveLayer' });
    vfxAdditiveLayer.blendMode = 'add';
    vfxAdditiveLayer.interactiveChildren = false;

    const lightingOverlayLayer = new Container({ label: 'lightingOverlayLayer' });
    lightingOverlayLayer.interactiveChildren = false;

    const floatingTextLayer = new Container({ label: 'floatingTextLayer' });
    floatingTextLayer.interactiveChildren = false;

    // Strict bottom-to-top order
    this.app.stage.addChild(
      groundLayer,
      decalAndTelegraphLayer,
      ySortWorldLayer,
      vfxAdditiveLayer,
      lightingOverlayLayer,
      floatingTextLayer,
    );

    this.layers = {
      groundLayer,
      decalAndTelegraphLayer,
      ySortWorldLayer,
      vfxAdditiveLayer,
      lightingOverlayLayer,
      floatingTextLayer,
    };
  }

  get width(): number {
    return this.app.screen.width;
  }

  get height(): number {
    return this.app.screen.height;
  }
}
