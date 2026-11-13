import Image from "next/image";

export function AuthArtwork() {
  return (
    <div className="aw-auth-artwork" aria-hidden="true">
      <Image
        src="/images/auth-mark.svg"
        width={500}
        height={560}
        alt=""
        priority
      />
    </div>
  );
}
