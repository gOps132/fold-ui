"use client";

import {
  FoldAvatar,
  FoldAvatarBadge,
  FoldAvatarFallback,
  FoldAvatarGroup,
  FoldAvatarGroupCount,
  FoldAvatarImage,
} from "@/registry/fold-ui/fold-avatar/fold-avatar";

const PORTRAIT =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#16202a"/><rect x="18" y="14" width="28" height="24" fill="#f8f0df"/><rect x="10" y="42" width="44" height="22" fill="#a62c37"/></svg>',
  );

export default function Demo() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-6">
      <FoldAvatar size="lg">
        <FoldAvatarImage src={PORTRAIT} alt="Kana Mori" />
        <FoldAvatarFallback>KM</FoldAvatarFallback>
        <FoldAvatarBadge aria-label="Online" />
      </FoldAvatar>

      <FoldAvatarGroup aria-label="Press team">
        <FoldAvatar>
          <FoldAvatarFallback>KM</FoldAvatarFallback>
        </FoldAvatar>
        <FoldAvatar>
          <FoldAvatarFallback>RT</FoldAvatarFallback>
        </FoldAvatar>
        <FoldAvatar>
          <FoldAvatarFallback>HS</FoldAvatarFallback>
        </FoldAvatar>
        <FoldAvatarGroupCount>+4</FoldAvatarGroupCount>
      </FoldAvatarGroup>
    </div>
  );
}
