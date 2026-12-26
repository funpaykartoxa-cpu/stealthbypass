import Image from "next/image";
import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" className="logo" aria-label="StealthBypass — на главную">
      <span className="logo__mark" aria-hidden="true">
        <Image
          src="/brand/logo-mark.png"
          alt=""
          width={34}
          height={34}
          sizes="34px"
        />
      </span>
      <span className="logo__text">
        <span className="logo__name">
          STEALTH<span>BYPASS</span>
        </span>
        <span className="logo__tag">control system</span>
      </span>
    </Link>
  );
}
