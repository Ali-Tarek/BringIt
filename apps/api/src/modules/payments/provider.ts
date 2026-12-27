import type { ApiEnv } from "@bringit/shared";

export type IntentionInput = {
  amountMinor: number;
  merchantReference: string;
  customer: { name: string; email: string };
  notificationUrl: string;
  redirectionUrl: string;
};

export type IntentionResult = {
  clientSecret: string;
  checkoutUrl: string;
};

export type PaymentProvider = {
  createIntention(input: IntentionInput): Promise<IntentionResult>;
};

export function resolvePaymentProviderName(
  env: ApiEnv,
): "fake" | "paymob" {
  return env.PAYMENT_PROVIDER ?? (env.NODE_ENV === "test" ? "fake" : "paymob");
}

export function paymobIntegrationIds(env: ApiEnv): number[] {
  const ids = [
    env.PAYMOB_INTEGRATION_ID_CARD ?? env.PAYMOB_INTEGRATION_ID,
    env.PAYMOB_INTEGRATION_ID_WALLET,
  ].filter((value): value is number => typeof value === "number");
  return [...new Set(ids)];
}

export function createFakePaymentProvider(): PaymentProvider {
  return {
    async createIntention(input) {
      return {
        clientSecret: `fake_${input.merchantReference}`,
        checkoutUrl: input.redirectionUrl,
      };
    },
  };
}

export function createPaymobPaymentProvider(env: ApiEnv): PaymentProvider {
  return {
    async createIntention(input) {
      const secret = env.PAYMOB_SECRET_KEY;
      const publicKey = env.PAYMOB_PUBLIC_KEY;
      if (!secret || !publicKey) {
        throw new Error("Paymob keys are not configured");
      }
      const [firstName, ...rest] = input.customer.name.trim().split(/\s+/);
      const response = await fetch(`${env.PAYMOB_BASE_URL}/v1/intention/`, {
        method: "POST",
        headers: {
          Authorization: `Token ${secret}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: input.amountMinor,
          currency: "EGP",
          payment_methods: paymobIntegrationIds(env),
          items: [
            {
              name: "Wallet top-up",
              amount: input.amountMinor,
              quantity: 1,
            },
          ],
          special_reference: input.merchantReference,
          billing_data: {
            first_name: firstName || "BringIt",
            last_name: rest.join(" ") || "User",
            email: input.customer.email,
            phone_number: "+201000000000",
            apartment: "NA",
            floor: "NA",
            street: "NA",
            building: "NA",
            shipping_method: "NA",
            postal_code: "NA",
            city: "Cairo",
            state: "Cairo",
            country: "EGY",
          },
          notification_url: input.notificationUrl,
          redirection_url: input.redirectionUrl,
        }),
      });
      if (!response.ok) {
        throw new Error(`Paymob intention failed: ${response.status}`);
      }
      const data = (await response.json()) as { client_secret?: string };
      if (!data.client_secret) {
        throw new Error("Paymob intention missing client_secret");
      }
      const checkoutUrl = new URL("/unifiedcheckout/", env.PAYMOB_BASE_URL);
      checkoutUrl.searchParams.set("publicKey", publicKey);
      checkoutUrl.searchParams.set("clientSecret", data.client_secret);
      return { clientSecret: data.client_secret, checkoutUrl: checkoutUrl.toString() };
    },
  };
}

export function createPaymentProvider(env: ApiEnv): PaymentProvider {
  return resolvePaymentProviderName(env) === "fake"
    ? createFakePaymentProvider()
    : createPaymobPaymentProvider(env);
}
