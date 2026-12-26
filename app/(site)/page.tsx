import { Hero } from "@/components/Hero";
import { Marquee } from "@/components/Marquee";
import { Registration } from "@/components/Registration";
import { getUserSession } from "@/lib/user-auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await getUserSession();

  return (
    <>
      <Hero authed={session !== null} />
      <Marquee />
      <Registration />
    </>
  );
}
