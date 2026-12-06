import { Composition } from "remotion";

import { DemoVideo } from "./DemoVideo";
import { FPS, HEIGHT, WIDTH } from "./theme";
import { timeline } from "./timeline";

export function RemotionRoot() {
  return (
    <Composition
      id="UmpammDemo"
      component={DemoVideo}
      durationInFrames={Math.ceil((timeline.durationMs / 1000) * FPS)}
      fps={FPS}
      width={WIDTH}
      height={HEIGHT}
    />
  );
}
