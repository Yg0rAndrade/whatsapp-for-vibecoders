import { Composition } from "remotion";
import { Video, DURACAO } from "./Video";
export const Root = () => (
  <Composition id="ZapDump" component={Video} width={1920} height={1080} fps={30} durationInFrames={DURACAO} />
);
