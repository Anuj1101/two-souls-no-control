export type Glyph = "square" | "circle" | "triangle" | "cross" | "guard" | "charge" | "jump" | "recover" | "swap" | "finish";
export const actionGlyph: Record<string,Glyph> = {
  kick:"triangle", grab:"cross", guard:"guard", heavy:"charge", jump:"jump", recover:"recover", swap:"swap", finish:"finish",
};
export function ControlGlyph({ glyph }: { glyph: Glyph }) {
  return <svg className="control-glyph" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
    {glyph==="square"&&<rect x="5" y="5" width="14" height="14" rx="1"/>}
    {glyph==="circle"&&<circle cx="12" cy="12" r="8"/>}
    {glyph==="triangle"&&<path d="M12 4 21 19H3Z"/>}
    {glyph==="cross"&&<path d="M6 6 18 18M18 6 6 18"/>}
    {glyph==="guard"&&<path d="M12 3 20 6v6c0 4-4 7-8 9-4-2-8-5-8-9V6Z"/>}
    {glyph==="charge"&&<path d="M13 2 5 13h6l-1 9 9-12h-7Z"/>}
    {glyph==="jump"&&<path d="M12 21V3m-7 7 7-7 7 7"/>}
    {glyph==="recover"&&<path d="M5 15a7 7 0 1 1 14-3m0-5v5h-5M5 15v5h5"/>}
    {glyph==="swap"&&<path d="M3 8h17m-5-5 5 5-5 5M21 16H4m5-5-5 5 5 5"/>}
    {glyph==="finish"&&<path d="m12 3 9 9-9 9-9-9Z"/>}
  </svg>;
}
