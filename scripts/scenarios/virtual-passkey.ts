import type { CDPSession, Page } from "playwright";

import { authScript } from "../../apps/worker/src/auth/pages.ts";

const CLERK = "https://clerk.fixture.test";

/**
 * Signs the page in as Clerk would, with the passkey ceremonies a real session has in place of a dev one's stand-ins.
 * `devices` adds what answers them.
 */
export async function useRealPasskeys(page: Page): Promise<CDPSession> {
  const devices = await page.context().newCDPSession(page);
  await devices.send("WebAuthn.enable");
  await page.route(`${CLERK}/**`, (route) =>
    route.fulfill({
      contentType: "text/javascript",
      headers: { "access-control-allow-origin": "*" },
      body: `window.Clerk = {
        load: async () => {},
        session: { getToken: async () => {} },
      };`,
    }),
  );
  await page.route("**/auth.js", async (route) => {
    const script = authScript({ dev: false, clerk: { key: "pk_test_fixture", frontendApi: CLERK } });
    await route.fulfill({ contentType: "text/javascript", body: await script.text() });
  });
  return devices;
}

export async function stopRealPasskeys(page: Page) {
  await page.unroute("**/auth.js");
  await page.unroute(`${CLERK}/**`);
}

/** A phone or a key that holds passkeys and answers at once. `prf` is whether it can make the lock's secret. */
export async function addDevice(
  devices: CDPSession,
  { prf = false, transport = "internal" }: { prf?: boolean; transport?: "internal" | "usb" } = {},
): Promise<string> {
  const { authenticatorId } = await devices.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      ctap2Version: "ctap2_1",
      transport,
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
      hasPrf: prf,
    },
  });
  return authenticatorId;
}
