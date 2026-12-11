import { Frame } from "./frame";

export function PanelPlates() {
  return (
    <>
      <div className="plate echo" aria-hidden />
      <div className="plate slab" aria-hidden />
      <div className="plate glass" aria-hidden />
      <Frame />
      <div className="plate beam" aria-hidden />
    </>
  );
}
