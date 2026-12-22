/* eslint-disable @next/next/no-img-element */
export function Crest({ size = 44 }: { size?: number }) {
  return <img src="/brand/crest@96.webp" srcSet="/brand/crest@96.webp 1x, /brand/crest@192.webp 2x" width={size} height={size} alt="" />;
}
