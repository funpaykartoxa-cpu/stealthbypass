import { Footer } from "@/components/Footer";
import { Nav } from "@/components/Nav";
import { PassedCelebration } from "@/components/PassedCelebration";
import { StoreUnavailableError } from "@/lib/errors";
import { getTest } from "@/lib/tests";
import { getUserSession } from "@/lib/user-auth";

export default async function SiteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getUserSession();
  let showCelebration = false;

  if (session) {
    try {
      const test = await getTest(session.accountId);
      showCelebration =
        test?.status === "passed" && test.celebrationSeen === false;
    } catch (error) {
      if (!(error instanceof StoreUnavailableError)) throw error;
    }
  }

  return (
    <>
      <Nav user={session ? { username: session.username } : null} />
      <main id="main">{children}</main>
      <Footer authed={session !== null} />
      {showCelebration ? <PassedCelebration /> : null}
    </>
  );
}
