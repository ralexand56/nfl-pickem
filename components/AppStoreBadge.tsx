import Image from "next/image";
import { APP_STORE_URL } from "@/lib/site";

// Apple's official "Download on the App Store" badge. Their guidelines don't
// allow recoloring or redrawing it, so only change its size.
export default function AppStoreBadge({ className }: { className?: string }) {
  return (
    <a href={APP_STORE_URL} className={className ?? "inline-block"}>
      <Image
        src="/images/app-store-badge.svg"
        alt="Download on the App Store"
        width={144}
        height={48}
        unoptimized
      />
    </a>
  );
}
